import type { Role } from '../role-names';

/**
 * How the Appointments screens are scoped to the signed-in identity. Pure, no Angular: covered by the contract tests.
 *
 *  Administrator, Staff   not locked: may filter by any doctor.
 *  Radiologist, ReferringPhysician   locked to their own `doctorId`: no doctor picker, the filter is always their id.
 *  Patient                locked to their own `patientId`: no doctor picker, the filter is always their id.
 *
 * Sending the id is defence in depth (the API already scopes by token) and keeps the mock and the real API consistent.
 * `unlinked` means the account has no doctor/patient id yet, so the UI explains it instead of showing a silent "0 appointments".
 */
export interface AppointmentScope {
  locked: boolean;
  doctorId?: string;
  patientId?: string;
  unlinked: boolean;
}

export interface ScopeIdentity { role: Role | string | null | undefined; doctorId?: string | null; patientId?: string | null }

export function appointmentScope(user: ScopeIdentity | null | undefined): AppointmentScope {
  const role = user?.role;
  if (role === 'Radiologist' || role === 'ReferringPhysician') {
    return { locked: true, doctorId: user?.doctorId ?? undefined, unlinked: !user?.doctorId };
  }
  if (role === 'Patient') return { locked: true, patientId: user?.patientId ?? undefined, unlinked: !user?.patientId };
  return { locked: false, unlinked: false };
}
