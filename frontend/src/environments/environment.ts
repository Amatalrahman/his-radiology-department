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
    registration: 'off',
    patients: 'http',
    doctors: 'http',
    inquiries: 'mock',
    users: 'mock',
    profiles: 'mock',
    appointments: 'http',
    exams: 'mock',
    files: 'mock',
    dashboard: 'mock',
    dicomViewer: 'mock',
  },
  /** Temporary integration switches (see DevBypass). */
  devBypass: {
    // Exams still use synthetic patient IDs. Disable this once the remaining exam integration uses HTTP.
    unscopedPatientAccess: true,
  },
};
