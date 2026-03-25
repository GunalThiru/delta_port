import { AppDataSource } from "../config/data-source";
import { Request, Response } from "express";

export interface ContainerData {
  id: number;
  container_no: string;
  stowage_bay: number;
  stowage_row: number;
  stowage_tier: number;
  empty_loaded: string;
  weight: number;
  port_discharge: string;
  container_type: string;
  size: number;
  vessel_id?: string;
  voyage_no?: string;
}

export class ImportService {

  // 🔹 GET VESSELS
  async getVessels() {
    return await AppDataSource.query(`
      SELECT DISTINCT vessel_name 
      FROM baplie_message
      WHERE status='ACTIVE'
      ORDER BY vessel_name
    `);
  }

  // 🔹 GET VOYAGES
  async getVoyages(vesselId: string) {
    return await AppDataSource.query(`
      SELECT DISTINCT voyage_no
      FROM baplie_message
      WHERE vessel_name = ?
      AND status='ACTIVE'
      ORDER BY voyage_no
    `, [vesselId]);
  }

  // 🔹 GET CONTAINERS
  async getContainers(vesselId: string, voyageNo: string): Promise<ContainerData[]> {

    const rows: any[] = await AppDataSource.query(`
      SELECT c.*, m.vessel_name, m.voyage_no
      FROM baplie_container c
      JOIN baplie_message m ON c.message_id = m.id
      WHERE m.vessel_name = ?
      AND m.voyage_no = ?
      AND m.status='ACTIVE'
    `, [vesselId, voyageNo]);

    return this.mapContainers(rows);
  }

  // 🔹 PARSE DATA
  private mapContainers(rows: any[]): ContainerData[] {

    return rows.map((row: any, index: number) => {

      let bay = 0, rowNum = 0, tier = 0;

      if (row.stowage_raw) {
        const match = String(row.stowage_raw)
          .split("::")[0]
          .match(/(\d{3})(\d{2})(\d{2})/);

        if (match) {
          bay = parseInt(match[1]);
          rowNum = parseInt(match[2]);
          tier = parseInt(match[3]);
        }
      }

      return {
        id: row.id || index + 1,
        container_no: row.container_no,
        stowage_bay: bay,
        stowage_row: rowNum,
        stowage_tier: tier,
        empty_loaded: row.full_empty_indicator == 5 ? "LOADED" : "EMPTY",
        weight: Number(row.weight || 0),
        port_discharge: row.port_discharge,
        container_type: row.container_type || "Dry",
        size: Number(row.container_size) || 20,
        vessel_id: row.vessel_id,
        voyage_no: row.voyage_no
      };

    }).filter(c => c.container_no && c.stowage_bay > 0);
  }

  // 🔹 BAY LIST
async getBayList(req: Request, res: Response) {

    try {

      const vesselId = req.query.vesselId;
      const voyage = req.query.voyage;
      console.log("vessselid-----"+vesselId+"-------voyege----"+voyage);

      const bays = await AppDataSource.query(`
        SELECT
          stowage_bay AS bay,
          COUNT(*) AS units,

          SUM(CASE WHEN container_size = 20 THEN 1 ELSE 0 END) AS size20,
          SUM(CASE WHEN container_size >= 40 THEN 1 ELSE 0 END) AS size40,

          SUM(
            CASE
              WHEN container_size = 20 THEN 1
              WHEN container_size >= 40 THEN 2
              ELSE 1
            END
          ) AS teu

        FROM baplie_container

        WHERE voyage_no = ? AND status='ACTIVE'

        GROUP BY stowage_bay
        ORDER BY stowage_bay
      `,[voyage]);
    console.log("Bays Result:", bays);
      res.json({
        success: true,
        bays
      });

    } catch (err) {

      res.status(500).json({
        success: false
      });

    }

  }

  // 🔹 ROWS + TIERS
  getRowsTiers(containers: ContainerData[]) {
    const rows = [...new Set(containers.map(c => c.stowage_row))].sort((a, b) => a - b);
    const tiers = [...new Set(containers.map(c => c.stowage_tier))].sort((a, b) => b - a);
    return { rows, tiers };
  }

}

export const importService = new ImportService();