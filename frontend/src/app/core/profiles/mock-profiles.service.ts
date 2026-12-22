import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { JsonStore } from '../mock/json-store';
import { mockContext } from '../mock/mock-base';
import { MOCK_PATIENT_ID } from '../mock/mock-ids';
import { apiError, seedGuid } from '../mock/mock-utils';
import { HistoryEntry, HistoryInput } from './profile.models';
import { ProfilesService } from './profiles.service';

const dayKey = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400_000).toISOString().slice(0, 10);

export const historyStore = new JsonStore<HistoryEntry>('his.mock.history.v2', () => [
  { id: seedGuid('his00000', 1), patientId: MOCK_PATIENT_ID, entryDate: dayKey(120), title: 'Referral consultation',
    notes: 'Referred for shoulder pain after a fall. Ultrasound requested.', recordedByUserId: null, createdAtUtc: new Date().toISOString(), updatedAtUtc: null },
  { id: seedGuid('his00000', 2), patientId: MOCK_PATIENT_ID, entryDate: dayKey(90), title: 'Shoulder ultrasound',
    notes: 'No rotator cuff tear. Mild bursitis.', recordedByUserId: null, createdAtUtc: new Date().toISOString(), updatedAtUtc: null },
  { id: seedGuid('his00000', 3), patientId: MOCK_PATIENT_ID, entryDate: dayKey(30), title: 'Follow-up advice',
    notes: 'Physiotherapy for six weeks, then clinical review.', recordedByUserId: null, createdAtUtc: new Date().toISOString(), updatedAtUtc: null },
]);

@Injectable()
export class MockProfilesService extends ProfilesService {
  private readonly ctx = mockContext();
  listHistory(patientId: string): Observable<HistoryEntry[]> {
    return this.ctx.run(() => {
      this.guardRead(patientId);
      return historyStore.all().filter((h) => h.patientId === patientId)
        .sort((a, b) => b.entryDate.localeCompare(a.entryDate) || b.createdAtUtc.localeCompare(a.createdAtUtc)).map((h) => ({ ...h }));
    });
  }

  addHistory(patientId: string, input: HistoryInput): Observable<HistoryEntry> {
    return this.ctx.run(() => {
      this.ctx.require('history.manage');
      this.validate(input);
      return { ...historyStore.add({
        id: crypto.randomUUID(), patientId, ...input, title: input.title.trim(),
        recordedByUserId: this.ctx.auth.user()?.id ?? null, createdAtUtc: new Date().toISOString(), updatedAtUtc: null,
      }) };
    });
  }

  updateHistory(patientId: string, id: string, input: HistoryInput): Observable<HistoryEntry> {
    return this.ctx.run(() => {
      this.ctx.require('history.manage');
      this.validate(input);
      const h = historyStore.find(id);
      if (!h || h.patientId !== patientId) throw apiError(404, 'History entry not found.');
      return { ...historyStore.update(id, { ...input, title: input.title.trim(), updatedAtUtc: new Date().toISOString() })! };
    });
  }

  deleteHistory(patientId: string, id: string): Observable<void> {
    return this.ctx.run(() => {
      this.ctx.require('history.manage');
      const h = historyStore.find(id);
      if (!h || h.patientId !== patientId) throw apiError(404, 'History entry not found.');
      historyStore.remove(id);
    });
  }

  private guardRead(patientId: string) {
    this.ctx.require('profiles.view');
    const u = this.ctx.auth.user();
    if (u?.role === 'Patient' && u.patientId !== patientId) throw apiError(403, 'Forbidden');
  }

  private validate(i: HistoryInput) {
    const errors: Record<string, string[]> = {};
    if (!i.title.trim()) errors['title'] = ['Title is required.'];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(i.entryDate)) errors['entryDate'] = ['Date is required.'];
    else if (i.entryDate > new Date().toISOString().slice(0, 10)) errors['entryDate'] = ['Date cannot be in the future.'];
    if (Object.keys(errors).length) throw apiError(400, 'One or more validation errors occurred.', errors);
  }
}
