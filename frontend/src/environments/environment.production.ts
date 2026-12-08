import type { AppEnvironment } from './environment.model';

/** Production build: always the real backend. Swapped in by angular.json fileReplacements. */
export const environment: AppEnvironment = {
  production: true,
  apiBaseUrl: '/api',
  mocks: {
    auth: false,
    patients: false,
    doctors: false,
    inquiries: false,
  },
};
