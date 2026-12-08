import { environment } from '../../environments/environment';

/** The current backend implements login/logout and patient CRUD except delete. */
export const features = {
  selfRegistration: environment.mocks.auth && environment.mocks.patients,
  doctors: environment.mocks.doctors,
  inquiries: environment.mocks.inquiries,
  patientDelete: environment.mocks.patients,
  photoRemoval: environment.mocks.patients,
  mockMode: Object.values(environment.mocks).some(Boolean),
} as const;
