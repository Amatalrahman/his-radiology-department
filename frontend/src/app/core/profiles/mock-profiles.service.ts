import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { JsonStore } from '../mock/json-store';
import { mockContext } from '../mock/mock-base';
import { MOCK_PATIENT_ID } from '../mock/mock-ids';
import { apiError, loadJson, saveJson, seedGuid } from '../mock/mock-utils';
import { HistoryEntry, HistoryInput, PatientProfile, PatientProfileInput } from './profile.models';
import { ProfilesService } from './profiles.service';

const dayKey = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400_000).toISOString().slice(0, 10);

export const historyStore = new JsonStore<HistoryEntry>('his.mock.history.v1', () => [
  { id: seedGuid('his00000', 1), patientId: MOCK_PATIENT_ID, date: dayKey(120), type: 'Visit', title: 'Referral consultation',
    details: 'Referred for shoulder pain after a fall. Ultrasound requested.', authorName: 'Dr. Karim Mansour', createdAtUtc: new Date().toISOString(), updatedAtUtc: null },
  { id: seedGuid('his00000', 2), patientId: MOCK_PATIENT_ID, date: dayKey(90), type: 'Procedure', title: 'Shoulder ultrasound',
    details: 'No rotator cuff tear. Mild bursitis.', authorName: 'Dr. Amira Haddad', createdAtUtc: new Date().toISOString(), updatedAtUtc: null },
  { id: seedGuid('his00000', 3), patientId: MOCK_PATIENT_ID, date: dayKey(30), type: 'Note', title: 'Follow-up advice',
    details: 'Physiotherapy for six weeks, then clinical review.', authorName: 'Dr. Karim Mansour', createdAtUtc: new Date().toISOString(), updatedAtUtc: null },
]);

const PROFILE_KEY = 'his.mock.profiles.v1';
const empty = (patientId: string): PatientProfile => ({
  patientId, bloodType: null, allergies: null, chronicConditions: null, emergencyContactName: null,
  emergencyContactPhone: null, insuranceProvider: null, insuranceNumber: null, updatedAtUtc: null,
});

@Injectable()
export class MockProfilesService extends ProfilesService {
  private readonly ctx = mockContext();
  private profiles = loadJson<Record<string, PatientProfile>>(PROFILE_KEY, () => ({
    [MOCK_PATIENT_ID]: { ...empty(MOCK_PATIENT_ID), bloodType: 'O+', allergies: 'Penicillin', emergencyContactName: 'Ahmed Ali', emergencyContactPhone: '+971501234000', insuranceProvider: 'Daman' },
  }));

  getProfile(patientId: string): Observable<PatientProfile> {
    return this.ctx.run(() => {
      this.guardRead(patientId);
      return { ...(this.profiles[patientId] ?? empty(patientId)) };
    });
  }

  saveProfile(patientId: string, input: PatientProfileInput): Observable<PatientProfile> {
    return this.ctx.run(() => {
      this.ctx.require('profiles.edit');
      const p: PatientProfile = { ...empty(patientId), ...input, patientId, updatedAtUtc: new Date().toISOString() };
      this.profiles[patientId] = p;
      saveJson(PROFILE_KEY, this.profiles);
      return { ...p };
    });
  }

  listHistory(patientId: string): Observable<HistoryEntry[]> {
    return this.ctx.run(() => {
      this.guardRead(patientId);
      return historyStore.all().filter((h) => h.patientId === patientId)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAtUtc.localeCompare(a.createdAtUtc)).map((h) => ({ ...h }));
    });
  }

  addHistory(patientId: string, input: HistoryInput): Observable<HistoryEntry> {
    return this.ctx.run(() => {
      this.ctx.require('history.manage');
      this.validate(input);
      return { ...historyStore.add({
        id: crypto.randomUUID(), patientId, ...input, title: input.title.trim(),
        authorName: this.ctx.auth.user()?.fullName ?? 'Unknown', createdAtUtc: new Date().toISOString(), updatedAtUtc: null,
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
    if (!/^\d{4}-\d{2}-\d{2}$/.test(i.date)) errors['date'] = ['Date is required.'];
    else if (i.date > new Date().toISOString().slice(0, 10)) errors['date'] = ['Date cannot be in the future.'];
    if (Object.keys(errors).length) throw apiError(400, 'One or more validation errors occurred.', errors);
  }
}
