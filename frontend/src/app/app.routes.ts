import { Routes } from '@angular/router';
import { DashboardComponent } from './dashboard/dashboard';
import { BayViewDisplayComponent } from './bay-view/bay-view';

export const routes: Routes = [

  // ✅ Default → Dashboard
  {
    path: '',
    component: DashboardComponent
  },

  // ✅ Bay View (with bay number)
 { path: 'bay-view', component: BayViewDisplayComponent },

  // ✅ Optional fallback
  {
    path: '**',
    redirectTo: ''
  }

];