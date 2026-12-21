/** How a module gets its data. `off` hides the module (routes, nav and links) entirely. */
export type ModuleMode = 'mock' | 'http' | 'off';

/**
 * One mode per backend module, so each one can be switched to the real API as soon as its
 * backend is delivered. Rule: with `auth: 'mock'` every other module must be `mock` or `off`
 * (a mock token is not accepted by the real API). Real auth with mocked modules is fine.
 */
export interface ModuleModes {
  auth: ModuleMode; // login / logout / session
  registration: ModuleMode; // POST /auth/register + GET /auth/me (`mock` only with auth `mock`)
  patients: ModuleMode;
  doctors: ModuleMode;
  inquiries: ModuleMode; // public contact form + inquiry inbox
  users: ModuleMode; // administrator user management
  profiles: ModuleMode; // extended patient profile + dated medical history
  appointments: ModuleMode; // appointments, availability, calendar sync status
  exams: ModuleMode; // exam requests + radiology workflow + reports
  files: ModuleMode; // file records + DICOM studies
  dashboard: ModuleMode; // administrator statistics
  /**
   * Which viewer opens a DICOM study (independent of `files`): 'mock' = built-in placeholder stack viewer,
   * 'http' = the real viewer embedded from the study's `viewerUrl`, 'off' = no viewer. See core/files/dicom-viewer.provider.ts.
   */
  dicomViewer: ModuleMode;
}

/** Shape shared by environment.ts (dev), environment.mock.ts and environment.production.ts. */
export interface AppEnvironment {
  production: boolean;
  /** Base URL of the REST API (absolute in dev, same-origin `/api` in production). */
  apiBaseUrl: string;
  modes: ModuleModes;
  /** Temporary integration switches. Every flag must be false in production (checked at startup). */
  devBypass: DevBypass;
}

export interface DevBypass {
  /**
   * true = Radiologist / ReferringPhysician see ALL patients (the pre-scoping behaviour). Use only while the
   * appointments/exams modules are still mock but `patients` is already real, so linked ids cannot match real patients.
   * Remove together with the scoping fallback when M2/M3 are integrated.
   */
  unscopedPatientAccess: boolean;
}
