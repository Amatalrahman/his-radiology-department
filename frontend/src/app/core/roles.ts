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

export const canViewPatients = (role: string | null | undefined) =>
  !!role && (PATIENT_VIEW_ROLES as readonly string[]).includes(role);

export const canManagePatients = (role: string | null | undefined) =>
  !!role && (PATIENT_WRITE_ROLES as readonly string[]).includes(role);

/** Where a signed-in user lands: patients go to /me, everyone else to /patients. */
export const homeFor = (role: string | null | undefined) =>
  canViewPatients(role) ? '/patients' : '/me';
