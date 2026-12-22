import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { HistoryEntry, HistoryInput } from './profile.models';

/** Patient medical history. Writes: Administrator, Radiologist and ReferringPhysician. */
@Injectable()
export abstract class ProfilesService {
  abstract listHistory(patientId: string): Observable<HistoryEntry[]>;
  abstract addHistory(patientId: string, input: HistoryInput): Observable<HistoryEntry>;
  abstract updateHistory(patientId: string, id: string, input: HistoryInput): Observable<HistoryEntry>;
  abstract deleteHistory(patientId: string, id: string): Observable<void>;
}
