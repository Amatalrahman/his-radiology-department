import { Routes } from '@angular/router';

export const PATIENT_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./patient-list/patient-list').then(m => m.PatientList),
  },
  {
    path: 'new',
    loadComponent: () => import('./patient-register/patient-register').then(m => m.PatientRegister),
  },
  {
    path: ':id/edit',
    loadComponent: () => import('./patient-edit/patient-edit').then(m => m.PatientEdit),
  },
];