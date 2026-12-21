export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export type BloodType = (typeof BLOOD_TYPES)[number];

/** Extended patient profile (one per patient). All fields optional. */
export interface PatientProfile {
  patientId: string;
  bloodType: BloodType | null;
  allergies: string | null;
  chronicConditions: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  insuranceProvider: string | null;
  insuranceNumber: string | null;
  updatedAtUtc: string | null;
}

export type PatientProfileInput = Omit<PatientProfile, 'patientId' | 'updatedAtUtc'>;

export const HISTORY_TYPES = ['Visit', 'Procedure', 'Diagnosis', 'Note'] as const;
export type HistoryType = (typeof HISTORY_TYPES)[number];

/** Dated medical history entry (newest date first). `date` is a calendar day, not a timestamp. */
export interface HistoryEntry {
  id: string;
  patientId: string;
  date: string; // yyyy-MM-dd
  type: HistoryType;
  title: string;
  details: string;
  authorName: string;
  createdAtUtc: string;
  updatedAtUtc: string | null;
}

export interface HistoryInput {
  date: string;
  type: HistoryType;
  title: string;
  details: string;
}
