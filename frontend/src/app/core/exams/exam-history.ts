import type { Exam } from './exam.models';

/**
 * Imaging history = FINALIZED reports only. A draft, a report-in-progress or an exam that has not reached the report stage
 * never appears here, whoever is looking (a Patient must never see a draft; clinicians read drafts on the exam page).
 * Pure so the contract tests can pin the rule.
 */
export interface ImagingHistoryItem {
  id: string;
  finalizedAtUtc: string;
  modality: Exam['modality'];
  bodyPart: string;
  outcome: string;
  impression: string;
  authorName: string;
}

export interface ImagingHistory { items: ImagingHistoryItem[]; /** exams not yet finalized: counted, never described */ pending: number }

type Row = Pick<Exam, 'id' | 'status' | 'modality' | 'bodyPart'> & { report?: Partial<NonNullable<Exam['report']>> | null };

export function imagingHistory(exams: readonly Row[]): ImagingHistory {
  const items: ImagingHistoryItem[] = [];
  let pending = 0;
  for (const e of exams) {
    const r = e.report;
    if (e.status === 'ReportFinalized' && r && r.finalizedAtUtc) {
      items.push({
        id: e.id, finalizedAtUtc: r.finalizedAtUtc, modality: e.modality, bodyPart: e.bodyPart,
        outcome: String(r.outcome ?? ''), impression: r.impression ?? '', authorName: r.authorName ?? '',
      });
    } else pending++;
  }
  items.sort((a, b) => b.finalizedAtUtc.localeCompare(a.finalizedAtUtc));
  return { items, pending };
}
