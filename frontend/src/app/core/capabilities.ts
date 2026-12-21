import { ROLES, Role } from './role-names';

/**
 * What each role may do. The backend is the authority (it answers 403); this matrix only decides
 * which buttons, nav entries and routes the UI offers. "Doctor" screens cover both clinical roles
 * (Radiologist and ReferringPhysician); Patient access is scoped to the user's own records by the API.
 */
export type Capability =
  | 'patients.view' | 'patients.viewAll' | 'patients.viewLinked' | 'patients.manage' | 'patients.delete' | 'patients.editOwnContact'
  | 'profiles.view' | 'profiles.edit' | 'history.manage'
  | 'doctors.manage'
  | 'users.manage'
  | 'inquiries.manage'
  | 'appointments.view' | 'appointments.book' | 'appointments.manage' | 'appointments.manageOwn'
  | 'appointments.status' | 'appointments.reopen' | 'appointments.sync'
  | 'exams.view' | 'exams.request' | 'exams.progress' | 'exams.report'
  | 'files.view' | 'files.upload' | 'files.delete'
  | 'dashboard.view';

const { Administrator: A, Staff: S, Radiologist: R, ReferringPhysician: P, Patient: T } = ROLES;

export const CAPABILITY_ROLES: Record<Capability, readonly Role[]> = {
  'patients.view': [A, S, R, P], // = viewAll + viewLinked
  'patients.viewAll': [A, S],
  'patients.viewLinked': [R, P], // only patients linked through their exams / referrals / appointments
  'patients.manage': [A, S],
  'patients.delete': [A, S],
  'patients.editOwnContact': [T], // a Patient edits only Phone, Email and Address of their own record
  'profiles.view': [A, S, R, P, T], // T = own profile only (API-scoped)
  'profiles.edit': [A, S, R, P],
  'history.manage': [A, S, R, P],
  'doctors.manage': [A],
  'users.manage': [A],
  'inquiries.manage': [A, S],
  'appointments.view': [A, S, P, T], // Radiologists work from exams, not the appointment book
  'appointments.book': [A, S, T], // not ReferringPhysician: Staff create the first patient-doctor link
  'appointments.manage': [A, S],
  'appointments.manageOwn': [T, P, R],
  'appointments.status': [A, S, R, P],
  'appointments.reopen': [A, S], // undo an accidental No-show
  'appointments.sync': [A, S],
  'exams.view': [A, S, R, P, T],
  'exams.request': [A, S, P],
  'exams.progress': [A, S, R],
  'exams.report': [R], // sole report author: draft, save and finalize (Administrator reads only)
  'files.view': [A, S, R, P, T],
  'files.upload': [A, S, R, P],
  'files.delete': [A, S],
  'dashboard.view': [A],
};

export const rolesFor = (cap: Capability): readonly Role[] => CAPABILITY_ROLES[cap];

export const hasCapability = (role: string | null | undefined, cap: Capability): boolean =>
  !!role && (CAPABILITY_ROLES[cap] as readonly string[]).includes(role);
