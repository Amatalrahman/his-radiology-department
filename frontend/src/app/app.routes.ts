import { Routes } from '@angular/router';
import { features } from './core/features';
import { featureGuard } from './core/feature.guard';
import { authGuard, guestGuard } from './core/auth/auth.guard';
import { capabilityGuard, inboxReadersToInboxGuard } from './core/auth/capability.guard';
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
        canActivate: [featureGuard(features.doctors)],
        title: 'Doctors',
        loadComponent: () => import('./features/doctors/doctor-list/doctor-list').then((m) => m.DoctorList),
      },
      // Administrator only. Static "new" before ":id" so it is never read as an id.
      {
        path: 'doctors/new',
        title: 'Add doctor',
        canActivate: [featureGuard(features.doctors), authGuard, roleGuard],
        data: { roles: DOCTOR_WRITE_ROLES },
        loadComponent: () => import('./features/doctors/doctor-edit/doctor-edit').then((m) => m.DoctorEdit),
      },
      {
        path: 'doctors/:id/edit',
        title: 'Edit doctor',
        canActivate: [featureGuard(features.doctors), authGuard, roleGuard],
        data: { roles: DOCTOR_WRITE_ROLES },
        loadComponent: () => import('./features/doctors/doctor-edit/doctor-edit').then((m) => m.DoctorEdit),
      },
      {
        path: 'doctors/:id',
        canActivate: [featureGuard(features.doctors)],
        title: 'Doctor profile',
        loadComponent: () => import('./features/doctors/doctor-detail/doctor-detail').then((m) => m.DoctorDetail),
      },
      {
        path: 'contact',
        canActivate: [featureGuard(features.inquiries), inboxReadersToInboxGuard],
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
        canActivate: [featureGuard(features.selfRegistration), guestGuard],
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

      // ---- appointments (static segments before ':id') ----
      {
        path: 'appointments',
        title: 'Appointments',
        canActivate: [featureGuard(features.appointments), capabilityGuard('appointments.view')],
        children: [
          { path: '', loadComponent: () => import('./features/appointments/appointment-list').then((m) => m.AppointmentList) },
          { path: 'calendar', title: 'Calendar', loadComponent: () => import('./features/appointments/appointment-calendar').then((m) => m.AppointmentCalendar) },
          {
            path: 'schedules', title: 'Doctor schedules', canActivate: [capabilityGuard('appointments.manage')],
            loadComponent: () => import('./features/appointments/doctor-schedule').then((m) => m.DoctorSchedule),
          },
          {
            path: 'new', title: 'Book appointment', canActivate: [capabilityGuard('appointments.book')],
            loadComponent: () => import('./features/appointments/appointment-book').then((m) => m.AppointmentBook),
          },
          { path: ':id', title: 'Appointment', loadComponent: () => import('./features/appointments/appointment-detail').then((m) => m.AppointmentDetail) },
        ],
      },

      // ---- imaging exams ----
      {
        path: 'exams',
        title: 'Imaging exams',
        canActivate: [featureGuard(features.exams), capabilityGuard('exams.view')],
        children: [
          { path: '', loadComponent: () => import('./features/exams/exam-list').then((m) => m.ExamList) },
          {
            path: 'new', title: 'Request exam', canActivate: [capabilityGuard('exams.request')],
            loadComponent: () => import('./features/exams/exam-request').then((m) => m.ExamRequest),
          },
          { path: ':id', title: 'Exam', loadComponent: () => import('./features/exams/exam-detail').then((m) => m.ExamDetail) },
        ],
      },
      {
        path: 'dashboard',
        title: 'Dashboard',
        canActivate: [featureGuard(features.dashboard), capabilityGuard('dashboard.view')],
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
      },

      // ---- administration ----
      {
        path: 'admin/inquiries',
        title: 'Inquiries',
        canActivate: [featureGuard(features.inquiries), capabilityGuard('inquiries.manage')],
        loadComponent: () => import('./features/inquiries/inquiry-inbox').then((m) => m.InquiryInbox),
      },
      {
        path: 'admin/users',
        title: 'User accounts',
        canActivate: [featureGuard(features.users), capabilityGuard('users.manage')],
        loadComponent: () => import('./features/users/user-list').then((m) => m.UserList),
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
