import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import { GoogleCalendarConnection } from './scheduling.models';

@Injectable({ providedIn: 'root' })
export class GoogleCalendarService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/doctors/me/google-calendar`;
  status() { return this.http.get<GoogleCalendarConnection>(this.url); }
  connect() { return this.http.post<{ authorizationUrl: string }>(`${this.url}/connect`, null); }
  disconnect() { return this.http.delete<void>(this.url); }
}
