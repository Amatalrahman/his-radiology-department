export const MODALITIES = ['MRI', 'CT', 'XRay', 'Ultrasound'] as const;
export type Modality = (typeof MODALITIES)[number];

export const PRIORITIES = ['Routine', 'Urgent', 'Stat'] as const;
export type Priority = (typeof PRIORITIES)[number];

/** The five workflow stages, in order. */
export const EXAM_STATUSES = ['Pending', 'CheckedIn', 'InProgress', 'AwaitingReview', 'ReportFinalized'] as const;
export type ExamStatus = (typeof EXAM_STATUSES)[number];

export const OUTCOMES = ['Normal', 'Abnormal', 'Inconclusive'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export interface FollowUp {
  recommended: boolean;
  recommendation: string | null;
  /** Suggested interval in days; null when not recommended or unspecified. */
  followUpInDays: number | null;
}

export interface ExamReport {
  findings: string;
  impression: string;
  outcome: Outcome;
  followUp: FollowUp;
  authorName: string;
  /** Null while the report is a draft (status AwaitingReview), set when finalized. */
  finalizedAtUtc: string | null;
  updatedAtUtc: string;
}

export interface ExamStatusChange {
  status: ExamStatus;
  changedAtUtc: string;
  changedByName: string;
  note: string | null;
}

export interface Exam {
  id: string;
  patientId: string;
  patientName: string;
  requestedById: string | null;
  requestedByName: string;
  assignedRadiologistId: string | null;
  assignedRadiologistName: string | null;
  modality: Modality;
  bodyPart: string;
  clinicalIndication: string;
  priority: Priority;
  /** Optional link to the appointment this exam came from. */
  sourceAppointmentId: string | null;
  status: ExamStatus;
  requestedAtUtc: string;
  scheduledAtUtc: string | null;
  report: ExamReport | null;
  statusHistory: ExamStatusChange[];
}

export interface ExamQuery {
  page: number;
  pageSize: number;
  status?: ExamStatus | '';
  modality?: Modality | '';
  patientId?: string;
  priority?: Priority | '';
  search?: string;
}

export interface ExamCreate {
  patientId: string;
  modality: Modality;
  bodyPart: string;
  clinicalIndication: string;
  priority: Priority;
  sourceAppointmentId: string | null;
  assignedRadiologistId: string | null;
  scheduledAtUtc: string | null;
}

/** Estimate shown while requesting an exam; the amounts are defined by the backend. */
export interface ExamPrice {
  modality: Modality;
  estimatedPrice: number;
  currency: string;
}

export interface ExamReportInput {
  findings: string;
  impression: string;
  outcome: Outcome;
  followUp: FollowUp;
}
