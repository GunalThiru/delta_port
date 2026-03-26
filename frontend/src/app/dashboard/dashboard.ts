import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { ApiService } from '../services/api.service';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

// ✅ Strong typing
interface BaySummary {
  bay: string;
  'size20': number;
  'size40': number;
  'units': number;
  'teu': number;
  Dry: number;
  Reefer: number;
  IMDG: number;
  Empty: number;
  Full: number;
  Weight: number;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './dashboard.html',
  styleUrls: ['./dashboard.css']
})
export class DashboardComponent implements OnInit {

  vessels: string[] = [];
  voyages: string[] = [];
  bays: BaySummary[] = [];

  selectedVessel = '';
  selectedVoyage = '';

  loading = false;
  error = '';

  activeTab: 'BAY' | 'VSP' = 'BAY';


    vspSummary: any[] = [];
    selectedParty: string | null = null;
    vspDetails: any[] = [];

  constructor(private api: ApiService, private router: Router) {}

  ngOnInit() {
    this.loadDashboardData();
  }

  // ================= LOAD DASHBOARD DATA =================
  async loadDashboardData() {
    try {
      this.loading = true;
      this.error = '';

      // 1️⃣ Load vessels
      const vesselRes: any = await this.api.getVessels().toPromise();
      if (!vesselRes.success || !vesselRes.vessels?.length) {
        this.error = 'No vessels found';
        this.loading = false;
        return;
      }

      this.vessels = vesselRes.vessels.map((v: any) => v.vessel_id);
      this.selectedVessel = this.vessels[0];

      // 2️⃣ Load voyages for the selected vessel
      const voyageRes: any = await this.api.getVoyages(this.selectedVessel).toPromise();
      if (!voyageRes.success || !voyageRes.voyages?.length) {
        this.error = 'No voyages found for the selected vessel';
        this.loading = false;
        return;
      }

      this.voyages = voyageRes.voyages.map((v: any) => v.voyage_no);
      this.selectedVoyage = this.voyages[0];

      // 3️⃣ Load bays for the selected vessel + voyage
      const baysRes: any = await this.api.getBayList(this.selectedVessel, this.selectedVoyage).toPromise();
      if (!baysRes.success) {
        this.error = 'Failed to load bays';
        this.bays = [];
      } else {
        this.bays = baysRes.data || [];
      }

    } catch (err) {
      console.error(err);
      this.error = 'Error loading dashboard data';
    } finally {
      this.loading = false;
    }
  }

  // ================= EVENTS =================
  async onVesselChange() {
    try {
      this.loading = true;
      this.error = '';

      // Reload voyages for the selected vessel
      const voyageRes: any = await this.api.getVoyages(this.selectedVessel).toPromise();
      if (!voyageRes.success || !voyageRes.voyages?.length) {
        this.voyages = [];
        this.error = 'No voyages found for this vessel';
        this.bays = [];
        return;
      }

      this.voyages = voyageRes.voyages.map((v: any) => v.voyage_no);
      this.selectedVoyage = this.voyages[0];

      // Reload bays
      await this.loadBaysForSelected();
    } catch (err) {
      console.error(err);
      this.error = 'Failed to load voyages';
    } finally {
      this.loading = false;
    }
  }

 async onVoyageChange() {
  if (this.activeTab === 'BAY') {
    await this.loadBaysForSelected();
  } else {
    await this.loadVspSummary();
  }
}

switchTab(tab: 'BAY' | 'VSP') {
  this.activeTab = tab;
  this.selectedParty = null;

  if (tab === 'BAY') {
    this.loadBaysForSelected();
  } else {
    this.loadVspSummary();
  }
}

  private async loadBaysForSelected() {
    if (!this.selectedVessel || !this.selectedVoyage) return;

    try {
      this.loading = true;
      this.error = '';

      const baysRes: any = await this.api.getBayList(this.selectedVessel, this.selectedVoyage).toPromise();
      if (!baysRes.success) {
        this.bays = [];
        this.error = 'Failed to load bays';
      } else {
        this.bays = baysRes.data || [];
      }
    } catch (err) {
      console.error(err);
      this.error = 'Failed to load bays';
      this.bays = [];
    } finally {
      this.loading = false;
    }
  }

 openBay(bay: string | number) {
  const bayNum = Number(bay);
  this.router.navigate(['/bay-view'], {
    queryParams: {
      vesselId: this.selectedVessel,
      voyage: this.selectedVoyage,
      bay: bayNum
    }
  });
}

async openParty(party: string) {
  try {
    this.loading = true;
    this.selectedParty = party;

    const res: any = await this.api.getVspDetails(
    
      this.selectedVoyage,
      party
    ).toPromise();

    if (res.success) {
      this.vspDetails = res.data || [];
    } else {
      this.vspDetails = [];
    }

  } catch (err) {
    console.error(err);
    this.error = 'Failed to load party details';
  } finally {
    this.loading = false;
  }
}

async loadVspSummary() {
  if (!this.selectedVoyage) return;

  try {
    this.loading = true;
    this.error = '';

    const res: any = await this.api.getVspSummary(
      
      this.selectedVoyage
    ).toPromise();

    if (res.success) {
      this.vspSummary = res.data || [];
    } else {
      this.vspSummary = [];
    }

  } catch (err) {
    console.error(err);
    this.error = 'Failed to load VSP summary';
  } finally {
    this.loading = false;
  }
}

get vspTotals() {
  if (!this.vspSummary || !this.vspSummary.length) return null;

  return this.vspSummary.reduce((acc, curr) => ({
    '20ft': acc['20ft'] + Number(curr['20ft'] || 0),
    '40ft': acc['40ft'] + Number(curr['40ft'] || 0),
    Units: acc.Units + Number(curr.Units || 0),
    TEU: acc.TEU + Number(curr.TEU || 0),
    Dry: acc.Dry + Number(curr.Dry || 0),
    Reefer: acc.Reefer + Number(curr.Reefer || 0),
    IMDG: acc.IMDG + Number(curr.IMDG || 0),
    Empty: acc.Empty + Number(curr.Empty || 0),
    Full: acc.Full + Number(curr.Full || 0),
    OnDeck: acc.OnDeck + Number(curr.OnDeck || 0),
    InHold: acc.InHold + Number(curr.InHold || 0),
    O_D: acc.O_D + Number(curr.O_D || 0),
    BB: acc.BB + Number(curr.BB || 0),
    Weight: acc.Weight + Number(curr.Weight || 0)
  }), {
    '20ft': 0,
    '40ft': 0,
    Units: 0,
    TEU: 0,
    Dry: 0,
    Reefer: 0,
    IMDG: 0,
    Empty: 0,
    Full: 0,
    OnDeck: 0,
    InHold: 0,
    O_D: 0,
    BB: 0,
    Weight: 0
  });
}

get bayTotals() {
  if (!this.bays || !this.bays.length) return null;
  return this.bays.reduce((acc, curr) => ({
    '20ft': acc['20ft'] + Number(curr['size20'] || 0),
    '40ft': acc['40ft'] + Number(curr['size40'] || 0),
    Units: acc.Units + Number(curr['units'] || 0),
    TEU: acc.TEU + Number(curr['teu'] || 0),

    Dry: acc.Dry + Number(curr['Dry'] || 0),
    Reefer: acc.Reefer + Number(curr['Reefer'] || 0),
    IMDG: acc.IMDG + Number(curr['IMDG'] || 0),
    Empty: acc.Empty + Number(curr['Empty'] || 0),
    Full: acc.Full + Number(curr['Full'] || 0),
    Weight: acc.Weight + Number(curr['Weight'] || 0)
  }), {
    '20ft': 0,
    '40ft': 0,
    Units: 0,

    TEU: 0,
    Dry: 0,
    Reefer: 0,
    IMDG: 0,
    Empty: 0,
    Full: 0,
    Weight: 0
  });
}

openContainer(c: any) {
  console.log("CLICKED:", c);  // 👈 check this

  const bay = Number(c.position.substring(0, 2));

  this.router.navigate(['/bay-view'], {
    queryParams: {
      vesselId: this.selectedVessel,
      voyage: this.selectedVoyage,
      bay: bay,
      party: this.selectedParty,
      container: c.container
    }
  });
}
}