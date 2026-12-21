import { Routes } from '@angular/router';
import { patientAccessGuard } from '../../core/auth/capability.guard';
import { roleGuard } from '../../core/auth/role.guard';
import { PATIENT_VIEW_ROLES, PATIENT_WRITE_ROLES } from '../../core/roles';

const view = { roles: PATIENT_VIEW_ROLES };
const write = { roles: PATIENT_WRITE_ROLES };

export const PATIENT_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Patients',
    canActivate: [roleGuard],
    data: view,
    loadComponent: () => import('./patient-list/patient-list').then((m) => m.PatientList),
  },
  // static segments first so "new" is never read as an :id
  {
    path: 'new',
    title: 'Register patient',
    canActivate: [roleGuard],
    data: write,
    loadComponent: () => import('./patient-register/patient-register').then((m) => m.PatientRegister),
  },
  {
    path: ':id/edit',
    title: 'Edit patient',
    canActivate: [roleGuard],
    data: write,
    loadComponent: () => import('./patient-edit/patient-edit').then((m) => m.PatientEdit),
  },
  {
    path: ':id',
    title: 'Patient',
    canActivate: [roleGuard, patientAccessGuard],
    data: view,
    loadComponent: () => import('./patient-detail/patient-detail').then((m) => m.PatientDetail),
  },
];
