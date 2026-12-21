import { Capability, hasCapability, rolesFor } from './capabilities';
import { isOn } from './modes';
import { ROLES, Role } from './role-names';

export { ROLES };
export type { Role };

/** Derived from the capability matrix (core/capabilities.ts). */
export const PATIENT_WRITE_ROLES: readonly Role[] = rolesFor('patients.manage');
export const PATIENT_VIEW_ROLES: readonly Role[] = rolesFor('patients.view');
export const DOCTOR_WRITE_ROLES: readonly Role[] = rolesFor('doctors.manage');

/** Clinical roles shown as "doctors" in the UI. */
export const DOCTOR_ROLES: readonly Role[] = [ROLES.Radiologist, ROLES.ReferringPhysician];
export const isDoctorRole = (role: string | null | undefined) =>
  !!role && (DOCTOR_ROLES as readonly string[]).includes(role);

/** All roles in dropdown order, with a one-line explanation shown under the selector. */
export const ROLE_OPTIONS: readonly { value: Role; label: string; hint: string }[] = [
  { value: ROLES.Radiologist, label: 'Radiologist', hint: 'Reads imaging and writes reports. Can view patients, exams and files.' },
  { value: ROLES.ReferringPhysician, label: 'Referring physician', hint: 'Requests imaging and books appointments. Can view patients, exams and files.' },
  { value: ROLES.Staff, label: 'Staff', hint: 'Registers patients, manages appointments and moves exams through check-in.' },
  { value: ROLES.Administrator, label: 'Administrator', hint: 'Full access, including users, doctors and the dashboard.' },
  { value: ROLES.Patient, label: 'Patient', hint: 'Sees only their own profile, appointments, reports and files.' },
];

export const DEFAULT_DOCTOR_ROLE: Role = ROLES.Radiologist;

export const isRole = (v: unknown): v is Role =>
  typeof v === 'string' && Object.values(ROLES).includes(v as Role);

export const can = (role: string | null | undefined, cap: Capability) => hasCapability(role, cap);
export const canViewPatients = (role: string | null | undefined) => hasCapability(role, 'patients.view');
export const canManagePatients = (role: string | null | undefined) => hasCapability(role, 'patients.manage');
export const canManageDoctors = (role: string | null | undefined) => hasCapability(role, 'doctors.manage');

/** Where a signed-in user lands: the first module that suits the role and is switched on. */
export function homeFor(role: string | null | undefined): string {
  switch (role) {
    case ROLES.Administrator:
      return isOn('dashboard') ? '/dashboard' : '/patients';
    case ROLES.Staff:
      return '/patients';
    case ROLES.Radiologist:
      return isOn('exams') ? '/exams' : '/me';
    case ROLES.ReferringPhysician:
      return isOn('appointments') ? '/appointments' : '/me';
    default:
      return '/me';
  }
}
