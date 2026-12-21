import { Capability } from '../capabilities';
import { Role } from '../role-names';
import { EXAM_STATUSES, Exam, ExamReportInput, ExamStatus, Modality } from './exam.models';

export const MODALITY_LABEL: Record<Modality, string> = { MRI: 'MRI', CT: 'CT', XRay: 'X-ray', Ultrasound: 'Ultrasound' };

export const stageIndex = (s: ExamStatus) => EXAM_STATUSES.indexOf(s);

/** Next stage in the 5-step workflow (null once the report is final). Workflow only moves forward. */
export const nextStatus = (s: ExamStatus): ExamStatus | null => EXAM_STATUSES[stageIndex(s) + 1] ?? null;

/**
 * The Radiologist worklist rule, shared by the exam list, the exam guard and the patient link so they can never disagree:
 * an exam is in your queue from Checked in onward when it is assigned to you or still unassigned (any radiologist may pick it up).
 * Pending exams are a front-desk matter and stay out.
 */
export const inRadiologistQueue = (e: { status: ExamStatus; assignedRadiologistId?: string | null }, doctorId: string | null | undefined): boolean =>
  !!doctorId && stageIndex(e.status) >= stageIndex('CheckedIn') && (!e.assignedRadiologistId || e.assignedRadiologistId === doctorId);

/** Who may move an exam INTO a stage. Mirrors what Member 3 enforces on the server. */
const MOVE_ROLES: Record<ExamStatus, readonly Role[]> = {
  Pending: [],
  CheckedIn: ['Administrator', 'Staff'],
  InProgress: ['Administrator', 'Staff', 'Radiologist'],
  AwaitingReview: ['Administrator', 'Staff', 'Radiologist'],
  ReportFinalized: ['Radiologist'], // only the report author finalizes
};

export const ADVANCE_LABEL: Record<ExamStatus, string> = {
  Pending: '', CheckedIn: 'Check in patient', InProgress: 'Start exam',
  AwaitingReview: 'Send for radiologist review', ReportFinalized: 'Finalize report',
};

export function canAdvance(role: Role | undefined, exam: Pick<Exam, 'status'>): boolean {
  const next = nextStatus(exam.status);
  return !!role && !!next && MOVE_ROLES[next].includes(role);
}

/** Report is editable (by the Radiologist only, see `exams.report`) while the exam awaits review. */
export const reportEditable = (exam: Pick<Exam, 'status'>) => exam.status === 'AwaitingReview';

export const hasReportCapability = (can: (c: Capability) => boolean) => can('exams.report');

/** Client-side check to give instant feedback; the server remains authoritative. */
export function reportErrors(r: Partial<ExamReportInput>): Record<string, string[]> {
  const e: Record<string, string[]> = {};
  if (!r.findings?.trim()) e['findings'] = ['Findings are required.'];
  if (!r.impression?.trim()) e['impression'] = ['Impression is required.'];
  if (!r.outcome) e['outcome'] = ['Choose an outcome.'];
  if (r.followUp?.recommended && !r.followUp.recommendation?.trim()) e['recommendation'] = ['Describe the recommended follow-up.'];
  return e;
}
