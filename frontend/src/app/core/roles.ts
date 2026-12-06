export const ROLES = {
  Administrator: 'Administrator',
  Staff: 'Staff',
  Radiologist: 'Radiologist',
  ReferringPhysician: 'ReferringPhysician',
  Patient: 'Patient',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

/** Can register, edit and delete patients. */
export const PATIENT_WRITE_ROLES: readonly Role[] = [ROLES.Administrator, ROLES.Staff];

/** Can open the patient list and detail pages (clinical roles are read-only). */
export const PATIENT_VIEW_ROLES: readonly Role[] = [
  ROLES.Administrator,
  ROLES.Staff,
  ROLES.Radiologist,
  ROLES.ReferringPhysician,
];

/** Can add, edit and delete doctors (and assign their account role). */
export const DOCTOR_WRITE_ROLES: readonly Role[] = [ROLES.Administrator];

/** All roles in dropdown order, with a one-line explanation shown under the selector. */
export const ROLE_OPTIONS: readonly { value: Role; label: string; hint: string }[] = [
  { value: ROLES.Radiologist, label: 'Radiologist', hint: 'Reads and reports imaging. Read-only access to patient records.' },
  { value: ROLES.ReferringPhysician, label: 'Referring physician', hint: 'Refers patients for imaging. Read-only access to patient records.' },
  { value: ROLES.Staff, label: 'Staff', hint: 'Registers, edits and deletes patient records.' },
  { value: ROLES.Administrator, label: 'Administrator', hint: 'Full access, including managing doctors and roles.' },
  { value: ROLES.Patient, label: 'Patient', hint: 'Can only see their own profile. No access to other patients.' },
];

export const DEFAULT_DOCTOR_ROLE: Role = ROLES.Radiologist;

export const isRole = (v: unknown): v is Role =>
  typeof v === 'string' && Object.values(ROLES).includes(v as Role);

export const canViewPatients = (role: string | null | undefined) =>
  !!role && (PATIENT_VIEW_ROLES as readonly string[]).includes(role);

export const canManagePatients = (role: string | null | undefined) =>
  !!role && (PATIENT_WRITE_ROLES as readonly string[]).includes(role);

/** Where a signed-in user lands: patients go to /me, everyone else to /patients. */
export const homeFor = (role: string | null | undefined) =>
  canViewPatients(role) ? '/patients' : '/me';

export const canManageDoctors = (role: string | null | undefined) =>
  !!role && (DOCTOR_WRITE_ROLES as readonly string[]).includes(role);
