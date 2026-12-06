/** Shape shared by environment.ts (dev) and environment.production.ts. */
export interface AppEnvironment {
  production: boolean;
  /** Base path of the REST API. The dev proxy forwards /api and /uploads to the backend. */
  apiBaseUrl: string;
  /** true = in-memory mock, false = real HTTP backend. One flag per data area. */
  mocks: {
    auth: boolean;
    patients: boolean;
    doctors: boolean;
    inquiries: boolean;
  };
}
