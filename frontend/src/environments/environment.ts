import type { AppEnvironment } from './environment.model';

/**
 * Development default: real auth and patients (delivered in Phase 1); Phase 2 modules run on
 * in-memory mocks until their backend is ready. Switch a module to 'http' the day its API lands.
 * For a fully offline demo use `ng serve -c mock` (every module mocked).
 */
export const environment: AppEnvironment = {
  production: false,
  apiBaseUrl: 'https://localhost:7277/api',
  modes: {
    auth: 'http',
    registration: 'off',
    patients: 'http',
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
    // Patients are real but appointments/exams are still mock: linked ids cannot match real patients. Set false once M2 + M3 are 'http'.
    unscopedPatientAccess: true,
  },
};
