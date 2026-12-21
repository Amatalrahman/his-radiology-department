/** Role names exactly as the backend (Domain.Constants.Roles) and the JWT use them. */
export const ROLES = {
  Administrator: 'Administrator',
  Staff: 'Staff',
  Radiologist: 'Radiologist',
  ReferringPhysician: 'ReferringPhysician',
  Patient: 'Patient',
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];
