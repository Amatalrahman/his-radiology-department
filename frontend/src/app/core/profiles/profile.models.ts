/** Dated medical history as returned by the patient history API. */
export interface HistoryInput {
  entryDate: string;
  title: string;
  notes: string | null;
}

export interface HistoryEntry extends HistoryInput {
  id: string;
  patientId: string;
  recordedByUserId: string | null;
  createdAtUtc: string;
  updatedAtUtc: string | null;
}
