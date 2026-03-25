import { Request, Response } from "express";
import { AppDataSource } from "../config/data-source";

export const importController = {

  // -----------------------------------
  // GET VESSELS
  // -----------------------------------
  async getVessels(req: Request, res: Response) {
    try {
      const vessels = await AppDataSource.query(`
        SELECT DISTINCT vessel_name AS vessel_id
        FROM baplie_message
        WHERE vessel_name IS NOT NULL
          AND vessel_name != ''
          AND status='ACTIVE'
        ORDER BY vessel_name ASC
      `);

      res.json({ success: true, vessels });

    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false });
    }
  },

  // -----------------------------------
  // GET VOYAGES
  // -----------------------------------
  async getVoyages(req: Request, res: Response) {
    try {
      const vesselId = req.query.vesselId;

      const voyages = await AppDataSource.query(`
        SELECT DISTINCT voyage_no
        FROM baplie_message
        WHERE vessel_name = ?
          AND status='ACTIVE'
        ORDER BY voyage_no
      `, [vesselId]);

      res.json({ success: true, voyages });

    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false });
    }
  },

  // -----------------------------------
  // GET BAY LIST (SUMMARY)
  // -----------------------------------
  async getBayList(req: Request, res: Response) {
    try {
      const vesselId = req.query.vesselId;
      const voyage = req.query.voyage;

      if (!vesselId || !voyage) {
        return res.status(400).json({
          success: false,
          message: "vesselId and voyage required"
        });
      }

      const bays = await AppDataSource.query(`
        SELECT 
          c.stowage_bay AS bay,
          COUNT(*) AS units,

          SUM(CASE WHEN c.container_size = 20 THEN 1 ELSE 0 END) AS size20,
          SUM(CASE WHEN c.container_size >= 40 THEN 1 ELSE 0 END) AS size40,

          SUM(
            CASE 
              WHEN c.container_size = 20 THEN 1
              WHEN c.container_size >= 40 THEN 2
              ELSE 1
            END
          ) AS teu,
             -- Type classification
        SUM(CASE WHEN container_type LIKE '%Reefer%' THEN 1 ELSE 0 END) AS Reefer,
        SUM(CASE WHEN container_type LIKE '%Hazard%' THEN 1 ELSE 0 END) AS IMDG,
        SUM(CASE WHEN container_type NOT LIKE '%Reefer%' THEN 1 ELSE 0 END) AS Dry,

        -- Load status
        SUM(CASE WHEN full_empty_indicator = 5 THEN 1 ELSE 0 END) AS Full,
        SUM(CASE WHEN full_empty_indicator != 5 THEN 1 ELSE 0 END) AS Empty,

        -- Deck / Hold (based on tier)
        SUM(CASE WHEN stowage_tier >= 80 THEN 1 ELSE 0 END) AS "OnDeck",
        SUM(CASE WHEN stowage_tier < 80 THEN 1 ELSE 0 END) AS "InHold",

        -- Oversize / Breakbulk (approx logic)
        SUM(CASE WHEN oversize_status = 'YES' THEN 1 ELSE 0 END) AS "O_D",
        SUM(CASE WHEN flatrack_status = 'YES' THEN 1 ELSE 0 END) AS "BB",

        SUM(weight) AS Weight


        FROM baplie_container c
        JOIN baplie_message m 
          ON c.message_id = m.id

        WHERE m.vessel_name = ?
          AND m.voyage_no = ?
          AND m.status = 'ACTIVE'

        GROUP BY c.stowage_bay
        ORDER BY c.stowage_bay
      `, [vesselId, voyage]);

      res.json({ success: true, data: bays });

    } catch (err) {
      console.error(err);
      res.status(500).json({ success: false });
    }
  },

  // -----------------------------------
  // GET BAY LAYOUT (MAIN FIXED API)
  // -----------------------------------
async getBayLayout(req: Request, res: Response) {
  try {
    const vesselId = req.query.vesselId as string;
    const voyage = req.query.voyage as string;
    const bay = Number(req.query.bay);

    console.log("==== API INPUT ====");
    console.log({ vesselId, voyage, bay });

    if (!vesselId || !voyage || !bay) {
      return res.status(400).json({
        success: false,
        message: "vesselId, voyage, bay required"
      });
    }

    // ✅ FETCH ALL CONTAINERS
    const containers: any[] = await AppDataSource.query(`
      SELECT 
        c.id,
        c.container_no,
        c.stowage_bay,
        c.stowage_row,
        c.stowage_tier,
        c.container_size,
        c.full_empty_indicator,
        c.port_discharge,
        c.container_type,
        c.weight,
        c.shipping_line
      FROM baplie_container c
      JOIN baplie_message m 
        ON c.message_id = m.id
      WHERE m.vessel_name = ?
        AND m.voyage_no = ?
        AND m.status = 'ACTIVE'
        AND c.status = 'ACTIVE'
    `, [vesselId, voyage]);

    console.log("==== TOTAL CONTAINERS FETCHED ====", containers.length);

    if (containers.length === 0) {
      console.log("❌ NO DATA FROM DB");
    } else {
      console.log("✅ SAMPLE CONTAINER:", containers[0]);
    }

    // -----------------------
    // ROWS + TIERS
    // -----------------------
    const rows = [...new Set(containers.map(c => Number(c.stowage_row)))]
      .filter(r => !isNaN(r))
      .sort((a,b)=>a-b);

    const tiers = [...new Set(containers.map(c => Number(c.stowage_tier)))]
      .filter(t => !isNaN(t))
      .sort((a,b)=>b-a);

    console.log("ROWS:", rows);
    console.log("TIERS:", tiers);

    // -----------------------
    // CURRENT BAY FILTER
    // -----------------------
    const bayContainers = containers.filter(
      c => Number(c.stowage_bay) === bay
    );

    console.log(`==== CONTAINERS IN BAY ${bay} ====`, bayContainers.length);

    if (bayContainers.length === 0) {
      console.log("❌ NO CONTAINERS IN THIS BAY");
    }

    // -----------------------
    // CONTAINER MAP
    // -----------------------
    const containerMap = new Map();

    for (const c of bayContainers) {
      const key = `${Number(c.stowage_row)}-${Number(c.stowage_tier)}`;
      containerMap.set(key, c);
    }

    console.log("==== SAMPLE MAP KEYS ====");
    console.log([...containerMap.keys()].slice(0, 10));

    // -----------------------
    // POSITION MAP
    // -----------------------
    const positionMap = new Map<string, any>();

    for (const c of containers) {
      const key = `${Number(c.stowage_bay)}-${Number(c.stowage_row)}-${Number(c.stowage_tier)}`;
      positionMap.set(key, c);
    }

    // -----------------------
    // BLOCKED LOGIC
    // -----------------------
    const blockedPositions = new Set<string>();

    for (const tier of tiers) {
      for (const row of rows) {

        const prev = positionMap.get(`${bay-1}-${row}-${tier}`);
        const curr = positionMap.get(`${bay}-${row}-${tier}`);
        const next = positionMap.get(`${bay+1}-${row}-${tier}`);

        const sizePrev = prev ? Number(prev.container_size) : null;
        const sizeCurr = curr ? Number(curr.container_size) : null;
        const sizeNext = next ? Number(next.container_size) : null;

        const key = `${row}-${tier}`;

        if (sizePrev === 40 || sizePrev === 45) blockedPositions.add(key);
        if (sizeNext === 40 || sizeNext === 45) blockedPositions.add(key);

        if (!curr && (sizePrev === 20 || sizePrev === 25)) blockedPositions.add(key);
        if (!curr && (sizeNext === 20 || sizeNext === 25)) blockedPositions.add(key);

        if (
          (sizeCurr === 40 || sizeCurr === 45) &&
          (sizePrev === 20 || sizePrev === 25)
        ) blockedPositions.add(key);

        if (
          (sizeCurr === 40 || sizeCurr === 45) &&
          (sizeNext === 20 || sizeNext === 25)
        ) blockedPositions.add(key);
      }
    }

    // -----------------------
    // BUILD GRID
    // -----------------------
    const cells: any[] = [];

    let nullCount = 0;

    for (const tier of tiers) {
      for (const row of rows) {

        const key = `${row}-${tier}`;
        const container = containerMap.get(key);

        if (!container) {
          nullCount++;
        }

        cells.push({
          row,
          tier,
          container: container ? {
            id: container.id,
            containerNumber: container.container_no,
            bay: Number(container.stowage_bay),
            type: container.container_type?.includes('Reefer') ? 'REEFER' : 'DRY',
            size: Number(container.container_size),
            destination: container.port_discharge,
            isFull: container.full_empty_indicator == 5,
            weight: Number(container.weight || 0),
            party: container.shipping_line
          } : null,
          isEmpty: !container,
          isBlocked: blockedPositions.has(key) && !container
        });

      }
    }

    console.log("==== DEBUG RESULT ====");
    console.log("Total Cells:", cells.length);
    console.log("Null Containers:", nullCount);
    console.log("Filled Containers:", cells.length - nullCount);

    // -----------------------
    // RESPONSE
    // -----------------------
    res.json({
      success: true,
      data: {
        bayNumber: bay,
        rows,
        tiers,
        cells
      }
    });

  } catch (err) {
    console.error("🔥 ERROR:", err);
    res.status(500).json({ success: false });
  }
},

async getVspSummary(req: Request, res: Response) {
  try {
    const { voyage } = req.query;

    const result = await AppDataSource.query(`
      SELECT
        shipping_line AS party,

        COUNT(*) AS Units,

        SUM(CASE WHEN container_size = 20 THEN 1 ELSE 0 END) AS "20ft",
        SUM(CASE WHEN container_size >= 40 THEN 1 ELSE 0 END) AS "40ft",

        SUM(
          CASE
            WHEN container_size = 20 THEN 1
            WHEN container_size >= 40 THEN 2
            ELSE 1
          END
        ) AS TEU,

        -- Type classification
        SUM(CASE WHEN container_type LIKE '%Reefer%' THEN 1 ELSE 0 END) AS Reefer,
        SUM(CASE WHEN container_type LIKE '%Hazard%' THEN 1 ELSE 0 END) AS IMDG,
        SUM(CASE WHEN container_type NOT LIKE '%Reefer%' THEN 1 ELSE 0 END) AS Dry,

        -- Load status
        SUM(CASE WHEN full_empty_indicator = 5 THEN 1 ELSE 0 END) AS Full,
        SUM(CASE WHEN full_empty_indicator != 5 THEN 1 ELSE 0 END) AS Empty,

        -- Deck / Hold (based on tier)
        SUM(CASE WHEN stowage_tier >= 80 THEN 1 ELSE 0 END) AS "OnDeck",
        SUM(CASE WHEN stowage_tier < 80 THEN 1 ELSE 0 END) AS "InHold",

        -- Oversize / Breakbulk (approx logic)
        SUM(CASE WHEN oversize_status = 'YES' THEN 1 ELSE 0 END) AS "O_D",
        SUM(CASE WHEN flatrack_status = 'YES' THEN 1 ELSE 0 END) AS "BB",

        SUM(weight) AS Weight

      FROM baplie_container
      WHERE voyage_no = ?
      AND status = 'ACTIVE'

      GROUP BY shipping_line
      ORDER BY shipping_line
    `, [voyage]);

    res.json({ success: true, data: result });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
},

async getVspDetailsByParty(req: Request, res: Response) {
  try {
    const { voyage, party } = req.query;

    const result = await AppDataSource.query(`
      SELECT
        container_no AS container,

        CONCAT(
          LPAD(stowage_bay,2,'0'),
          LPAD(stowage_row,2,'0'),
          LPAD(stowage_tier,2,'0')
        ) AS position,

        size_type AS SiTy,
        container_size AS size,
        container_type AS type,

        CASE WHEN full_empty_indicator = 5 THEN 'Full' ELSE 'Empty' END AS laden,

        port_load AS POL,
        port_discharge AS POD,

        additional_indicator AS DIM,
        weight AS maxWeight,

        0 AS VGM,
        'No' AS VGMDoc,

        CASE WHEN stowage_tier >= 80 THEN 'On Deck' ELSE 'Hold' END AS onDeck,

        dg_status AS IMOClass,
        NULL AS UNNO,
        NULL AS Temp,

        oversize_status AS OD,
        '1' AS document,

        shipping_line AS party

      FROM baplie_container

      WHERE voyage_no = ?
      AND shipping_line = ?
      AND status = 'ACTIVE'

      ORDER BY stowage_bay, stowage_row, stowage_tier
    `, [voyage, party]);

    res.json({ success: true, data: result });

  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false });
  }
}

};