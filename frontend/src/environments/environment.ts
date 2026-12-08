import type { AppEnvironment } from './environment.model';

/**
 * Development defaults. Each data area can be switched between the in-memory
 * mock and the real HTTP backend on its own, so we can flip them one by one as
 * M2 / M3 endpoints become available:
 *
 *   mocks.auth      -> M3  (/api/auth/login, /register, /me, /logout)
 *   mocks.patients  -> M2  (/api/patients)
 *   mocks.doctors   -> M2  (/api/doctors)
 *   mocks.inquiries -> M2  (/api/inquiries)
 *
 * `false` = real HTTP. With `ng serve`, proxy.conf.json forwards /api and
 * /uploads to http://localhost:5282.
 */
export const environment: AppEnvironment = {
  production: false,
  apiBaseUrl: '/api',
  mocks: {
    auth: true,
    patients: true,
    doctors: true,
    inquiries: true,
  },
};
