import type { AppEnvironment } from './environment.model';

// Default: real backend. For a standalone synthetic demo, set all four flags to true.
// Do not mix real patient data and mock identities.
export const environment: AppEnvironment = {
  production: false,
  apiBaseUrl: 'https://localhost:7277/api',
  mocks: {
    auth: false,
    patients: false,
    doctors: false,
    inquiries: false
  },
};
