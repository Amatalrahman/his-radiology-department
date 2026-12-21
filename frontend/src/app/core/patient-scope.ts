import { hasCapability } from './capabilities';
import { inRadiologistQueue } from './exams/exam.rules';
import type { ExamStatus } from './exams/exam.models';
import type { Role } from './role-names';

/**
 * Which patients a signed-in user may see.
 *  all    – Administrator, Staff
 *  linked – Radiologist (patients on exams in their queue; appointments only count if the API ever returns any, the role has no appointment book),
 *           ReferringPhysician (their referrals, appointments and exams)
 *  self   – Patient (their own record only)
 * Pure functions, no Angular: covered by the contract tests. The backend stays the authority (it must answer 403/404);
 * this decides what the UI lists, offers in pickers and lets you open.
 */
export type PatientScope = 'all' | 'linked' | 'self' | 'none';

export const patientScope = (role: Role | string | null | undefined): PatientScope => {
  if (hasCapability(role, 'patients.viewAll')) return 'all';
  if (hasCapability(role, 'patients.viewLinked')) return 'linked';
  return role === 'Patient' ? 'self' : 'none';
};

export interface ScopeUser { id: string; role: Role | string; fullName: string; doctorId?: string | null; patientId?: string | null }
export interface LinkAppointment { patientId: string; doctorId: string; createdByName?: string | null }
export interface LinkExam { patientId: string; status?: ExamStatus; requestedById?: string | null; requestedByName?: string | null; assignedRadiologistId?: string | null }

/** Patient ids a clinical user is linked to. Empty for roles whose scope is not 'linked'. */
export function linkedPatientIds(user: ScopeUser, appointments: readonly LinkAppointment[], exams: readonly LinkExam[]): Set<string> {
  const out = new Set<string>();
  if (user.role === 'Radiologist') {
    // One rule for Exams, Appointments and Patients: your patients are the people on exams in your queue
    // (assigned to you, or unassigned and checked in — see inRadiologistQueue) plus anyone booked with you.
    // `exams` come from the caller's own API-scoped list; an exam without a status is trusted as already scoped.
    for (const e of exams) {
      const mine = e.status ? inRadiologistQueue({ status: e.status, assignedRadiologistId: e.assignedRadiologistId }, user.doctorId)
        : !!user.doctorId && (!e.assignedRadiologistId || e.assignedRadiologistId === user.doctorId);
      if (mine) out.add(e.patientId);
    }
    for (const a of appointments) if (user.doctorId && a.doctorId === user.doctorId) out.add(a.patientId);
  } else if (user.role === 'ReferringPhysician') {
    for (const a of appointments) {
      if ((user.doctorId && a.doctorId === user.doctorId) || (a.createdByName && a.createdByName === user.fullName)) out.add(a.patientId);
    }
    for (const e of exams) {
      if (e.requestedById === user.id || (e.requestedByName && e.requestedByName === user.fullName)
        || (user.doctorId && e.requestedById === user.doctorId)) out.add(e.patientId);
    }
  }
  return out;
}

/** May this user open this patient's record? `linked` is only consulted for the 'linked' scope. */
export function canOpenPatient(user: ScopeUser, patientId: string, linked: ReadonlySet<string> | null): boolean {
  switch (patientScope(user.role)) {
    case 'all': return true;
    case 'self': return !!user.patientId && user.patientId === patientId;
    case 'linked': return !!linked && linked.has(patientId);
    default: return false;
  }
}
