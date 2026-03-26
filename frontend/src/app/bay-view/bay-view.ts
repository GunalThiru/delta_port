import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule} from '@angular/common';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { ApiService, BayViewData } from '../services/api.service';


@Component({
  selector: 'app-bay-view-display',
  standalone: true,
  imports: [CommonModule, RouterModule, FormsModule],
  templateUrl: './bay-view.html',
  styleUrls: ['./bay-view.css']
})
export class BayViewDisplayComponent implements OnInit, OnDestroy  {

  bayNumber!: number;
  bayData: BayViewData | null = null;

  vesselId: string = '';
  voyage: string = '';

  vessels: string[] = [];
  voyages: string[] = [];
  availableBays: number[] = [];

  loading = false;
  error = '';

  vesselRows: number[] = [];
  vesselTiers: number[] = [];

  cells: any[] = [];
  cellMap = new Map<string, any>();

  aboveDeckTiers: number[] = [];
  belowDeckTiers: number[] = [];

selectedParty: string | null = null;
highlightContainers = new Set<string>();

containerCount = 0;

showDropdowns = false;

  private routeSub!: Subscription;

  constructor(
    private apiService: ApiService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {

    this.loadVessels();

    this.routeSub = this.route.queryParams.subscribe(params => {

      const bay = params['bay'] ? Number(params['bay']) : null;
      const vessel = params['vesselId'] || '';
      const voyage = params['voyage'] || '';

      if (
        bay === this.bayNumber &&
        vessel === this.vesselId &&
        voyage === this.voyage
      ) return;

      this.selectedParty = params['party'] || null;
      this.bayNumber = bay!;
      this.vesselId = vessel;
      this.voyage = voyage;

       this.showDropdowns = !this.selectedParty;

      this.loadBay();
    });
  }

  ngOnDestroy() {
    if (this.routeSub) this.routeSub.unsubscribe();
  }

  // ===================== VESSELS =====================
  loadVessels() {
    this.apiService.getVessels().subscribe({
      next: res => {
        if (res.success) {
          this.vessels = res.vessels.map((v: any) => v.vessel_id);

          if (!this.vesselId && this.vessels.length > 0) {
            this.vesselId = this.vessels[0];
          }

          this.loadVoyages();
        }
      },
      error: () => console.error('Failed to load vessels')
    });
  }

  // ===================== VOYAGES =====================
  loadVoyages() {
    if (!this.vesselId) return;

    this.apiService.getVoyages(this.vesselId).subscribe({
      next: res => {
        if (res.success) {
          this.voyages = res.voyages.map((v: any) => v.voyage_no);

          if (!this.voyage && this.voyages.length > 0) {
            this.voyage = this.voyages[0];
          }

          this.loadAvailableBays();
        }
      },
      error: () => console.error('Failed to load voyages')
    });
  }

  // ===================== BAY LIST =====================
  loadAvailableBays() {
    if (!this.vesselId || !this.voyage) return;

    this.apiService.getBayList(this.vesselId, this.voyage).subscribe({
      next: res => {
        if (res.success) {

          this.availableBays = res.data.map((b: any) => Number(b.bay));

          if (!this.availableBays.includes(this.bayNumber)) {
            this.bayNumber = this.availableBays[0];
          }

          this.loadBay();
        }
      },
      error: () => console.error('Failed to load bays')
    });
  }

  // ===================== BAY VIEW =====================
  loadBay() {
    if (!this.vesselId || !this.voyage || !this.bayNumber) return;

    this.loading = true;

    this.apiService.getBayView(this.vesselId, this.voyage, this.bayNumber).subscribe({
      next: res => {

        if (!res.success) {
          this.error = "Failed to load bay";
          this.loading = false;
          return;
        }

        this.bayData = res.data;

        this.highlightContainers.clear();

        if (this.selectedParty) {
          for (const cell of res.data.cells) {
            if (cell.container?.party === this.selectedParty) {
              this.highlightContainers.add(cell.container.containerNumber);
            }
          }
        }

        // ✅ USE BACKEND ROWS & TIERS (IMPORTANT FIX)
        // this.vesselRows = this.generateRows(); // res.data.rows;
        // this.vesselTiers = this.generateTiers(); // res.data.tiers;

        this.processRowsAndTiers(res.data);


        this.buildGrid(res.data.cells);

        this.splitDecks();

        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.error = "API Error";
        this.loading = false;
      }
    });
  }

  // ===================== GRID =====================
buildGrid(serverCells: any[]) {

  this.cells = [];
  this.cellMap.clear();

  const serverMap = new Map<string, any>();
  for (const c of serverCells) {
    serverMap.set(`${c.row}-${c.tier}`, c);
  }

  for (const tier of this.vesselTiers) {
    for (const row of this.vesselRows) {

      const key = `${row}-${tier}`;
      const serverCell = serverMap.get(key);

      const cell = serverCell || {
        row,
        tier,
        isEmpty: true,
        isBlocked: false,
        container: null
      };

      // ✅ IMPORTANT FIX
      this.cellMap.set(key, cell);
      this.cells.push(cell);   // 🔥 THIS LINE WAS MISSING
    }
  }

  console.log("GRID BUILT:", this.cells.length);
}

formatRows(rows: number[]): number[] {
  const port: number[] = [];
  const starboard: number[] = [];
  let center: number[] = [];

  for (const r of rows) {
    if (r === 0) center.push(r);
    else if (r % 2 === 1) port.push(r);
    else starboard.push(r);
  }

  return [
    ...port.sort((a, b) => b - a),   // 5,3,1
    ...center,                       // 0
    ...starboard.sort((a, b) => a - b) // 2,4,6
  ];
}

splitDecks() {

  this.aboveDeckTiers = this.vesselTiers.filter(t => t >= 80);
  this.belowDeckTiers = this.vesselTiers.filter(t => t < 80);

}

  getCell(row: number, tier: number) {
    return this.cellMap.get(`${row}-${tier}`);
  }

  changeBay(newBay: number) {
    this.router.navigate(['/bay-view'], {
      queryParams: {
        vesselId: this.vesselId,
        voyage: this.voyage,
        bay: newBay
      }
    });
  }

  onVesselChange() {
    this.voyage = '';
    this.loadVoyages();
  }

  onVoyageChange() {
    this.loadAvailableBays();
  }
getCellClass(row: number, tier: number) {
  const cell = this.getCell(row, tier);
  if (!cell) return '';

  const classes = [];

  if (cell.isBlocked) classes.push('blocked');

  if (!cell.isEmpty) {
    classes.push('occupied');
    classes.push(`size-${cell.container.size}`);

    // NEW HIGHLIGHT LOGIC
    if (this.selectedParty) {
      if (cell.container?.party === this.selectedParty) {
        classes.push('highlight');
      } else {
        classes.push('dim'); // fade others
      }
    }
  }

  return classes;
}



  showDetails(cell: any) {
    if (!cell || cell.isEmpty) return;

    const c = cell.container;

    alert(
      `Container: ${c.containerNumber}
        Row: ${cell.row}
        Tier: ${cell.tier}
        Size: ${c.size}
        Destination: ${c.destination || 'N/A'}
        Weight: ${c.weight} kg
        Status: ${c.isFull ? 'Full' : 'Empty'}`
    );
  }

  trackByTier(index: number, tier: number) {
  return tier;
}

trackByRow(index: number, row: number) {
  return row;
}

// generateRows(): number[] {
//   const port = [16,14,12,10,8,6,4,2];
//   const center = [0];
//   const starboard = [1,3,5,7,9,11,13,15];

//   return [...port, ...center, ...starboard];
// }
// generateTiers(): number[] {

//   const aboveDeck = [94,92,90,88,86,84,82,80];
//   const belowDeck = [18,16,14,12,10,8,6,4,2,0];

//   return [...aboveDeck, ...belowDeck];
// }

get containerCountForParty(): number {
  if (!this.bayData || !this.bayData.cells) return 0;
  if (!this.selectedParty) return this.containerCount;
  return this.bayData.cells.filter(c => c.container?.party === this.selectedParty).length;
}


processRowsAndTiers(res: any) {

  /* ===================== ROWS ===================== */

  let rows = (res.rows || [])
    .map((r: any) => Number(r))
    .sort((a: number, b: number) => a - b);

  const evenRows = rows.filter((r: number) => r % 2 === 0);
  const oddRows = rows.filter((r: number) => r % 2 !== 0);

  const maxEven = evenRows.length ? Math.max(...evenRows) : 0;
  const maxOdd = oddRows.length ? Math.max(...oddRows) : 1;

  /* 🔥 add TWO extra rows */
  const extraEven1 = maxEven + 2;
  const extraEven2 = maxEven + 4;

  const extraOdd1 = maxOdd + 2;
  const extraOdd2 = maxOdd + 4;

  if (!rows.includes(extraEven1)) rows.push(extraEven1);
  if (!rows.includes(extraEven2)) rows.push(extraEven2);

  if (!rows.includes(extraOdd1)) rows.push(extraOdd1);
  if (!rows.includes(extraOdd2)) rows.push(extraOdd2);

  /* 🔥 ensure center row exists */
  if (!rows.includes(0)) rows.push(0);

  /* 🔥 split rows */
  const leftRows = rows
    .filter((r: number) => r % 2 === 0 && r !== 0)
    .sort((a: number, b: number) => b - a);

  const rightRows = rows
    .filter((r: number) => r % 2 !== 0)
    .sort((a: number, b: number) => a - b);

  /* 🔥 FINAL ROW ORDER */
  this.vesselRows = [...leftRows, 0, ...rightRows];


  /* ===================== TIERS ===================== */

  let tiers = (res.tiers || [])
    .map((t: any) => Number(t))
    .sort((a: number, b: number) => a - b);

  const maxTier = tiers.length ? Math.max(...tiers) : 80;

  /* 🔥 add ONE extra above deck */
  const extraTop = maxTier + 2;
  if (!tiers.includes(extraTop)) {
    tiers.push(extraTop);
  }

  /* 🔥 force deck line */
  if (!tiers.includes(80)) {
    tiers.push(80);
  }

  /* 🔥 ensure minimum below deck */
  const minTier = Math.min(...tiers);
  if (minTier > 0) {
    tiers.push(0);
  }

  /* 🔥 sort descending */
  tiers.sort((a: number, b: number) => b - a);

  /* ===================== SPLIT ===================== */

  this.aboveDeckTiers = tiers
    .filter((t: number) => t >= 80)
    .sort((a: number, b: number) => b - a);

  /* BELOW DECK */

  const belowDeckFromDB = tiers.filter((t: number) => t < 80);

  const maxBelowDeck = belowDeckFromDB.length
    ? Math.max(...belowDeckFromDB)
    : 0;

  /* 🔥 add TWO visual tiers above DB max */
  const startTier = maxBelowDeck + 4;

  this.belowDeckTiers = [];

  for (let t = startTier; t >= 0; t -= 2) {
    this.belowDeckTiers.push(t);
  }

  /* 🔥 FINAL combined (used by grid builder) */
  this.vesselTiers = [...this.aboveDeckTiers, ...this.belowDeckTiers];
}






}