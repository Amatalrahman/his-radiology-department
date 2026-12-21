import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { HistoryEntry, HistoryInput, PatientProfile, PatientProfileInput } from './profile.models';

/**
 * Extended patient profile + dated medical history (/api/patients/{id}/profile, /history).
 * Read: Administrator, Staff, clinicians; a Patient may read their own. Write: Administrator, Staff, clinicians.
 */
@Injectable()
export abstract class ProfilesService {
  abstract getProfile(patientId: string): Observable<PatientProfile>;
  abstract saveProfile(patientId: string, input: PatientProfileInput): Observable<PatientProfile>;
  abstract listHistory(patientId: string): Observable<HistoryEntry[]>;
  abstract addHistory(patientId: string, input: HistoryInput): Observable<HistoryEntry>;
  abstract updateHistory(patientId: string, id: string, input: HistoryInput): Observable<HistoryEntry>;
  abstract deleteHistory(patientId: string, id: string): Observable<void>;
}
