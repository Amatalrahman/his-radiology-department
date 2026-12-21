import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { HistoryEntry, HistoryInput, PatientProfile, PatientProfileInput } from './profile.models';
import { ProfilesService } from './profiles.service';

@Injectable()
export class HttpProfilesService extends ProfilesService {
  private readonly http = inject(HttpClient);
  private readonly base = (patientId: string) => `${environment.apiBaseUrl}/patients/${encodeURIComponent(patientId)}`;

  getProfile(patientId: string): Observable<PatientProfile> {
    return this.http.get<PatientProfile>(`${this.base(patientId)}/profile`);
  }
  saveProfile(patientId: string, input: PatientProfileInput): Observable<PatientProfile> {
    return this.http.put<PatientProfile>(`${this.base(patientId)}/profile`, input);
  }
  listHistory(patientId: string): Observable<HistoryEntry[]> {
    return this.http.get<HistoryEntry[]>(`${this.base(patientId)}/history`);
  }
  addHistory(patientId: string, input: HistoryInput): Observable<HistoryEntry> {
    return this.http.post<HistoryEntry>(`${this.base(patientId)}/history`, input);
  }
  updateHistory(patientId: string, id: string, input: HistoryInput): Observable<HistoryEntry> {
    return this.http.put<HistoryEntry>(`${this.base(patientId)}/history/${encodeURIComponent(id)}`, input);
  }
  deleteHistory(patientId: string, id: string): Observable<void> {
    return this.http.delete<void>(`${this.base(patientId)}/history/${encodeURIComponent(id)}`);
  }
}
