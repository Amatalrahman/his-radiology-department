import type { AppEnvironment } from './environment.model';

/** Fully mocked build (`ng serve -c mock` / `ng build -c mock`): no backend needed. */
export const environment: AppEnvironment = {
  production: false,
  apiBaseUrl: 'https://localhost:7277/api',
  modes: {
    auth: 'mock',
    registration: 'mock',
    patients: 'mock',
    doctors: 'mock',
    inquiries: 'mock',
    users: 'mock',
    profiles: 'mock',
    appointments: 'mock',
    exams: 'mock',
    files: 'mock',
    dashboard: 'mock',
    dicomViewer: 'mock',
  },
  /** Temporary integration switches (see DevBypass). */
  devBypass: {
    // Everything is mock, so the real scoping rules apply.
    unscopedPatientAccess: false,
  },
};
