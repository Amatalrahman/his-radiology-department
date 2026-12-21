import type { AppEnvironment } from './environment.model';

/**
 * Production build: zero mocks. Every module talks to the real API. Set a module to 'off'
 * only if its backend is not deployed (its routes and nav entries then disappear).
 */
export const environment: AppEnvironment = {
  production: true,
  apiBaseUrl: '/api',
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
    // Must stay false (checked at startup).
    unscopedPatientAccess: false,
  },
};
