import type { Appointment } from './appointment.models';

/**
 * Compact Visits / Activity row: when, what happened to it (status) and a neutral label.
 * Deliberately no `reason`: that is free text a clinician or patient typed and may read like a diagnosis.
 */
export interface VisitSummary { id: string; startUtc: string; status: Appointment['status']; label: string }

export function visitSummaries(appts: readonly Pick<Appointment, 'id' | 'startUtc' | 'status' | 'doctorName'>[], limit = 10): { items: VisitSummary[]; more: number } {
  const all = [...appts].sort((a, b) => b.startUtc.localeCompare(a.startUtc));
  return {
    items: all.slice(0, limit).map((a) => ({ id: a.id, startUtc: a.startUtc, status: a.status, label: `Appointment with ${a.doctorName}` })),
    more: Math.max(0, all.length - limit),
  };
}
