import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { PagedResult } from '../models';
import {
  Appointment, AppointmentCreate, AppointmentQuery, AppointmentReschedule, AppointmentStatus, Slot, SlotQuery,
} from './appointment.models';

/**
 * Appointments (/api/appointments). The API scopes lists by caller: a Patient sees their own,
 * a doctor sees theirs, Administrator and Staff see all. Conflicts answer 409 with a readable title.
 */
@Injectable()
export abstract class AppointmentsService {
  abstract list(q: AppointmentQuery): Observable<PagedResult<Appointment>>;
  abstract get(id: string): Observable<Appointment>;
  abstract create(input: AppointmentCreate): Observable<Appointment>;
  abstract reschedule(id: string, input: AppointmentReschedule): Observable<Appointment>;
  abstract cancel(id: string, reason: string): Observable<Appointment>;
  /** POST /appointments/{id}/status. `note` is optional, except for reopening a No-show (NoShow → Scheduled), where it is the audit reason. */
  abstract setStatus(id: string, status: AppointmentStatus, note?: string | null): Observable<Appointment>;
  /** GET /doctors/{id}/availability: free and taken slots inside a UTC window. */
  abstract slots(q: SlotQuery): Observable<Slot[]>;
  /** POST /appointments/{id}/calendar-sync: retry a failed Google Calendar sync. */
  abstract retrySync(id: string): Observable<Appointment>;
}
