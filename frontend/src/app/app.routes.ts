import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';
import { roleGuard } from './core/auth/role.guard';
import { DOCTOR_WRITE_ROLES, PATIENT_VIEW_ROLES } from './core/roles';
import { MainLayout } from './layout/main-layout/main-layout';

export const routes: Routes = [
  {
    path: '',
    component: MainLayout,
    children: [
      // ---- public ----
      {
        path: '',
        pathMatch: 'full',
        title: 'Radiology HIS',
        loadComponent: () => import('./features/home/home').then((m) => m.Home),
      },
      {
        path: 'doctors',
        title: 'Doctors',
        loadComponent: () => import('./features/doctors/doctor-list/doctor-list').then((m) => m.DoctorList),
      },
      // Administrator only. Static "new" before ":id" so it is never read as an id.
      {
        path: 'doctors/new',
        title: 'Add doctor',
        canActivate: [authGuard, roleGuard],
        data: { roles: DOCTOR_WRITE_ROLES },
        loadComponent: () => import('./features/doctors/doctor-edit/doctor-edit').then((m) => m.DoctorEdit),
      },
      {
        path: 'doctors/:id/edit',
        title: 'Edit doctor',
        canActivate: [authGuard, roleGuard],
        data: { roles: DOCTOR_WRITE_ROLES },
        loadComponent: () => import('./features/doctors/doctor-edit/doctor-edit').then((m) => m.DoctorEdit),
      },
      {
        path: 'doctors/:id',
        title: 'Doctor profile',
        loadComponent: () => import('./features/doctors/doctor-detail/doctor-detail').then((m) => m.DoctorDetail),
      },
      {
        path: 'contact',
        title: 'Contact us',
        loadComponent: () => import('./features/contact/contact').then((m) => m.Contact),
      },
      {
        path: 'login',
        title: 'Sign in',
        canActivate: [guestGuard],
        loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
      },
      {
        path: 'register',
        title: 'Create account',
        canActivate: [guestGuard],
        loadComponent: () => import('./features/auth/register/register').then((m) => m.Register),
      },

      // ---- signed in ----
      {
        path: 'me',
        title: 'My profile',
        canActivate: [authGuard],
        loadComponent: () => import('./features/me/me').then((m) => m.Me),
      },
      {
        path: 'patients',
        title: 'Patients',
        canActivate: [authGuard, roleGuard],
        data: { roles: PATIENT_VIEW_ROLES },
        loadChildren: () => import('./features/patients/patients.routes').then((m) => m.PATIENT_ROUTES),
      },

      // ---- errors ----
      {
        path: 'forbidden',
        title: 'Access denied',
        loadComponent: () => import('./features/errors/forbidden/forbidden').then((m) => m.Forbidden),
      },
      {
        path: '**',
        title: 'Page not found',
        loadComponent: () => import('./features/errors/not-found/not-found').then((m) => m.NotFound),
      },
    ],
  },
];
