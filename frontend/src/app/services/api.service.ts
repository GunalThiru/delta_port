import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

// ================= TYPES =================

export interface Vessel {
  vessel_id: string;
}

export interface Voyage {
  voyage_no: string;
}

export interface BaySummary {
  bay: string;
  units: number;
  size20: number;
  size40: number;
  teu: number;
}

export interface BayCell {
  row: number;
  tier: number;
  isEmpty: boolean;
  isBlocked: boolean;
  container: any | null;
}

export interface BayViewData {
  bayNumber: number;
  rows: number[];
  tiers: number[];
  cells: BayCell[];
  stats: any;
}

// ================= SERVICE =================

@Injectable({ providedIn: 'root' })
export class ApiService {

  private baseUrl = 'http://localhost:5000/api/import';

  constructor(private http: HttpClient) {}

  // ================= VESSELS =================
  getVessels(): Observable<any> {
    return this.http.get(`${this.baseUrl}/vessels`);
  }

  // ================= VOYAGES =================
  getVoyages(vesselId: string): Observable<any> {
    const params = new HttpParams().set('vesselId', vesselId);
    return this.http.get(`${this.baseUrl}/voyages`, { params });
  }

  // ================= BAY LIST (Dashboard) =================
  getBayList(vesselId: string, voyage: string): Observable<any> {
    const params = new HttpParams()
      .set('vesselId', vesselId)
      .set('voyage', voyage);

    return this.http.get(`${this.baseUrl}/bays`, { params });
  }

  // ================= BAY VIEW (MAIN GRID) =================
  getBayView(vesselId: string, voyage: string, bay: number): Observable<any> {
    const params = new HttpParams()
      .set('vesselId', vesselId)
      .set('voyage', voyage)
      .set('bay', bay.toString());

    return this.http.get(`${this.baseUrl}/bay-layout`, { params });
  }


getVspSummary(voyage: string) {
  return this.http.get(`${this.baseUrl}/vsp?voyage=${voyage}`);
}

getVspDetails(voyage: string, party: string) {
  return this.http.get(`${this.baseUrl}/vsp-details?voyage=${voyage}&party=${party}`);
}
}