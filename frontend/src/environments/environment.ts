import type { AppEnvironment } from './environment.model';

/**
 * Development uses real auth, patients, doctors, and appointments. Remaining modules run on
 * in-memory mocks until their backend integration is ready.
 * For a fully offline demo use `ng serve -c mock` (every module mocked).
 */
export const environment: AppEnvironment = {
  production: false,
  apiBaseUrl: 'https://localhost:7277/api',
  modes: {
    auth: 'http',
    registration: 'http',
    patients: 'http',
    doctors: 'http',
    inquiries: 'http',
    users: 'http',
    profiles: 'http',
    appointments: 'http',
    exams: 'http',
    files: 'http',
    dashboard: 'http',
    dicomViewer: 'http',
  },
  /** Temporary integration switches (see DevBypass). */
  devBypass: {
    // Exams still use synthetic patient IDs. Disable this once the remaining exam integration uses HTTP.
    unscopedPatientAccess: false,
  },
};
