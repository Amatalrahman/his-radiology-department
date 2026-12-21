import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PagedResult } from '../models';
import { queryRecord } from '../paging';
import {
  Appointment, AppointmentCreate, AppointmentQuery, AppointmentReschedule, AppointmentStatus, Slot, SlotQuery,
} from './appointment.models';
import { AppointmentsService } from './appointments.service';

@Injectable()
export class HttpAppointmentsService extends AppointmentsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/appointments`;
  private readonly one = (id: string) => `${this.url}/${encodeURIComponent(id)}`;

  list(q: AppointmentQuery): Observable<PagedResult<Appointment>> {
    return this.http.get<PagedResult<Appointment>>(this.url, { params: new HttpParams({ fromObject: queryRecord(q) }) });
  }
  get(id: string): Observable<Appointment> { return this.http.get<Appointment>(this.one(id)); }
  create(input: AppointmentCreate): Observable<Appointment> { return this.http.post<Appointment>(this.url, input); }
  reschedule(id: string, input: AppointmentReschedule): Observable<Appointment> {
    return this.http.post<Appointment>(`${this.one(id)}/reschedule`, input);
  }
  cancel(id: string, reason: string): Observable<Appointment> {
    return this.http.post<Appointment>(`${this.one(id)}/cancel`, { reason });
  }
  setStatus(id: string, status: AppointmentStatus, note?: string | null): Observable<Appointment> {
    return this.http.post<Appointment>(`${this.one(id)}/status`, note ? { status, note } : { status });
  }
  slots(q: SlotQuery): Observable<Slot[]> {
    const { doctorId, ...rest } = q;
    return this.http.get<Slot[]>(`${environment.apiBaseUrl}/doctors/${encodeURIComponent(doctorId)}/availability`,
      { params: new HttpParams({ fromObject: queryRecord(rest) }) });
  }
  retrySync(id: string): Observable<Appointment> { return this.http.post<Appointment>(`${this.one(id)}/calendar-sync`, null); }
}
