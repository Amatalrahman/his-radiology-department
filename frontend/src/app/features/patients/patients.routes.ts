import { Routes } from '@angular/router';

export const PATIENT_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./patient-list/patient-list').then(m => m.PatientList),
  },
  // later: { path: 'new', ... }, { path: ':id/edit', ... }
];