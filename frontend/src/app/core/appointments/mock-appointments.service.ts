import { isRadiologist } from '../doctors/doctor-kind';
import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { DoctorsService } from '../doctors/doctors.service';
import { JsonStore } from '../mock/json-store';
import { mockContext } from '../mock/mock-base';
import { apiError, mockLinks, seedGuid } from '../mock/mock-utils';
import { PagedResult } from '../models';
import { paginate } from '../paging';
import { PatientsService } from '../patients/patients.service';
import { addDays, cairoDateKey, cairoLocalToUtc, cairoToday, cairoTimeKey, formatCairo, weekday } from '../time';
import {
  Appointment, AppointmentCreate, AppointmentQuery, AppointmentReschedule, AppointmentStatus, AppointmentStatusChange, CalendarSync, Slot, SlotQuery,
} from './appointment.models';
import { MIN_NOTE, canCancel, canReopen, canReschedule, isActive, nextStatuses, overlaps } from './appointment.rules';
import { AppointmentsService } from './appointments.service';

const DOCS = ['Dr. Amira Haddad', 'Dr. Karim Mansour', 'Dr. Salma Rashid', 'Dr. Tariq Younes', 'Dr. Reem Darwish', 'Dr. Faisal Barakat', 'Dr. Hossam Fathy', 'Dr. Nadia Karam', 'Dr. Samir Aziz', 'Dr. Laila Mourad'];
const PATS = ['Omar Hassan', 'Layla Ahmed', 'Youssef Ali', 'Mariam Khalil', 'Khalid Saeed', 'Nour Ibrahim', 'Hana Mostafa', 'Ahmed Farouk'];
/** Mock doctor #6 simulates a calendar that rejects the first sync, so the retry UI can be demonstrated. */
const FAILING_DOCTOR = seedGuid('doc00000', 10); // a referring physician whose calendar rejects syncs (demo of the Failed state)

const WORK_DAYS = new Set([0, 1, 2, 3, 4]); // Sunday-Thursday (Egypt working week)
const OPEN = '09:00';
const CLOSE = '17:00';

const synced = (id: string, action: 'Created' | 'Updated' | 'Removed'): CalendarSync => ({
  status: 'Synced', provider: 'GoogleCalendar', eventId: `mockevt${id.slice(0, 8)}`,
  eventUrl: action === 'Removed' ? null : `https://calendar.google.com/calendar/event?eid=mock-${id.slice(0, 8)}`,
  lastAction: action, lastSyncedAtUtc: new Date().toISOString(), error: null,
});
const failed = (): CalendarSync => ({
  status: 'Failed', provider: 'GoogleCalendar', eventId: null, eventUrl: null, lastAction: null,
  lastSyncedAtUtc: null, error: 'Google Calendar rejected the request (403): calendar not shared with the service account.',
});

function seed(): Appointment[] {
  const today = cairoToday();
  const mk = (n: number, dayOffset: number, time: string, doc: number, pat: number, status: AppointmentStatus, reason: string): Appointment => {
    const id = seedGuid('apt00000', n);
    const startUtc = cairoLocalToUtc(addDays(today, dayOffset), time);
    const created = new Date(Date.now() - 5 * 86400_000).toISOString();
    const trail: AppointmentStatusChange[] = [{ status: 'Scheduled', changedAtUtc: created, changedByName: 'Staff Account', note: 'Booked' }];
    if (status !== 'Scheduled') trail.push({ status, changedAtUtc: new Date(new Date(startUtc).getTime() - 3600_000).toISOString(), changedByName: 'Staff Account', note: status === 'Cancelled' ? 'Patient asked to cancel.' : null });
    return {
      id, patientId: seedGuid('pat00000', pat), patientName: PATS[pat - 1], doctorId: seedGuid('doc00000', doc), doctorName: DOCS[doc - 1],
      startUtc, endUtc: new Date(new Date(startUtc).getTime() + 30 * 60000).toISOString(), status, reason, notes: null,
      cancellationReason: status === 'Cancelled' ? 'Patient asked to cancel.' : null,
      calendarSync: status === 'Cancelled' ? synced(id, 'Removed') : synced(id, 'Created'),
      createdByName: 'Staff Account', createdAtUtc: created, updatedAtUtc: null, statusHistory: trail,
    };
  };
  const rows = [
    mk(1, 0, '10:00', 7, 2, 'Confirmed', 'Shoulder MRI follow-up'),
    mk(2, 0, '11:30', 9, 1, 'Scheduled', 'Brain MRI review'),
    mk(3, 1, '09:30', 8, 3, 'Scheduled', 'Chest CT'),
    mk(4, 1, '13:00', 7, 4, 'Scheduled', 'Knee ultrasound'),
    mk(5, 2, '10:30', 8, 5, 'Scheduled', 'Breast ultrasound follow-up'),
    mk(6, 3, '12:00', 10, 6, 'Scheduled', 'Pediatric imaging review'),
    mk(7, -2, '10:00', 5, 7, 'Cancelled', 'Chest X-ray results review'),
    mk(8, -3, '09:00', 9, 8, 'Completed', 'Spine MRI'),
    mk(9, 0, '09:00', 5, 4, 'CheckedIn', 'Knee ultrasound results review'),   // doctor 5 = the mock ReferringPhysician
    mk(11, 1, '11:00', 5, 2, 'Scheduled', 'Abdominal ultrasound results review'),
    mk(10, 0, '09:30', 8, 5, 'NoShow', 'Breast ultrasound follow-up'),
  ];
  // past completed visits spread over six months feed the dashboard "visits by month" chart
  const counts = [3, 5, 4, 6, 7, 5];
  let n = 100;
  counts.forEach((c, i) => {
    for (let k = 0; k < c; k++) rows.push(mk(n++, -(35 + i * 30 + k), '10:00', [7, 8, 9, 10][k % 4], (k % 8) + 1, 'Completed', 'Imaging consultation'));
  });
  return rows;
}

export const appointmentStore = new JsonStore<Appointment>('his.mock.appointments.v4', seed);

mockLinks.register((patientId) => {
  const n = appointmentStore.all().filter((a) => a.patientId === patientId && isActive(a.status)).length;
  return n ? `${n} appointment${n === 1 ? '' : 's'}` : null;
});

@Injectable()
export class MockAppointmentsService extends AppointmentsService {
  private readonly ctx = mockContext();
  private readonly doctors = inject(DoctorsService);
  private readonly patients = inject(PatientsService);

  list(q: AppointmentQuery): Observable<PagedResult<Appointment>> {
    return this.ctx.run(() => {
      this.ctx.require('appointments.view');
      const u = this.ctx.auth.user()!;
      const from = q.from ? new Date(q.from).getTime() : -Infinity;
      const to = q.to ? new Date(q.to).getTime() : Infinity;
      const rows = appointmentStore.all()
        .filter((a) => this.visible(a))
        .filter((a) => !q.status || a.status === q.status)
        .filter((a) => !q.doctorId || a.doctorId === q.doctorId)
        .filter((a) => !q.patientId || a.patientId === q.patientId)
        .filter((a) => new Date(a.startUtc).getTime() >= from && new Date(a.startUtc).getTime() < to)
        .sort((a, b) => a.startUtc.localeCompare(b.startUtc));
      void u;
      return paginate(rows.map((a) => structuredClone(a)), q.page, q.pageSize);
    });
  }

  get(id: string): Observable<Appointment> {
    return this.ctx.run(() => {
      this.ctx.require('appointments.view');
      return structuredClone(this.find(id));
    });
  }

  create(input: AppointmentCreate): Observable<Appointment> {
    return this.ctx.runAsync(async () => {
      this.ctx.require('appointments.book');
      const u = this.ctx.auth.user()!;
      if (u.role === 'Patient' && u.patientId !== input.patientId) throw apiError(403, 'Forbidden');
      this.validateWindow(input.startUtc, input.durationMinutes);
      if (!input.reason.trim()) throw apiError(400, 'One or more validation errors occurred.', { reason: ['Reason is required.'] });
      const start = new Date(input.startUtc).getTime();
      const end = start + input.durationMinutes * 60000;
      this.assertFree(input.doctorId, input.patientId, start, end);
      const doctor = await firstValueFrom(this.doctors.get(input.doctorId));
      if (isRadiologist(doctor)) throw apiError(400, 'One or more validation errors occurred.', { doctorId: ['Appointments are booked with a referring physician. Radiologists are assigned to exams.'] });
      const patientName = u.role === 'Patient' ? u.fullName : (await firstValueFrom(this.patients.get(input.patientId))).fullName;
      const id = crypto.randomUUID();
      const appt: Appointment = {
        id, patientId: input.patientId, patientName, doctorId: input.doctorId, doctorName: doctor.fullName,
        startUtc: new Date(start).toISOString(), endUtc: new Date(end).toISOString(), status: 'Scheduled',
        reason: input.reason.trim(), notes: input.notes, cancellationReason: null,
        calendarSync: input.doctorId === FAILING_DOCTOR ? failed() : synced(id, 'Created'),
        createdByName: u.fullName, createdAtUtc: new Date().toISOString(), updatedAtUtc: null,
        statusHistory: [{ status: 'Scheduled', changedAtUtc: new Date().toISOString(), changedByName: u.fullName, note: 'Booked' }],
      };
      return structuredClone(appointmentStore.add(appt));
    });
  }

  reschedule(id: string, input: AppointmentReschedule): Observable<Appointment> {
    return this.ctx.run(() => {
      const a = this.mutable(id);
      if (!canReschedule(a.status)) throw apiError(409, `A ${a.status.toLowerCase()} appointment cannot be rescheduled.`);
      this.validateWindow(input.startUtc, input.durationMinutes);
      const start = new Date(input.startUtc).getTime();
      const end = start + input.durationMinutes * 60000;
      this.assertFree(a.doctorId, a.patientId, start, end, a.id);
      this.log(a, a.status, `Rescheduled to ${formatCairo(new Date(start).toISOString(), 'datetime')}`);
      Object.assign(a, {
        startUtc: new Date(start).toISOString(), endUtc: new Date(end).toISOString(), updatedAtUtc: new Date().toISOString(),
        calendarSync: a.doctorId === FAILING_DOCTOR && !a.calendarSync.eventId ? failed() : synced(a.id, 'Updated'),
      });
      appointmentStore.persist();
      return structuredClone(a);
    });
  }

  cancel(id: string, reason: string): Observable<Appointment> {
    return this.ctx.run(() => {
      const a = this.mutable(id);
      if (!canCancel(a.status)) throw apiError(409, `A ${a.status.toLowerCase()} appointment cannot be cancelled.`);
      if (!reason.trim()) throw apiError(400, 'One or more validation errors occurred.', { reason: ['A cancellation reason is required.'] });
      this.log(a, 'Cancelled', reason.trim());
      Object.assign(a, {
        status: 'Cancelled', cancellationReason: reason.trim(), updatedAtUtc: new Date().toISOString(),
        calendarSync: a.calendarSync.eventId ? synced(a.id, 'Removed') : { ...a.calendarSync, status: 'NotSynced', error: null },
      });
      appointmentStore.persist();
      return structuredClone(a);
    });
  }

  setStatus(id: string, status: AppointmentStatus, note?: string | null): Observable<Appointment> {
    return this.ctx.run(() => {
      this.ctx.require('appointments.status');
      const a = this.find(id);
      this.assertVisible(a);
      const text = (note ?? '').trim();
      if (canReopen(a.status) && status === 'Scheduled') {
        // Undo an accidental No-show: Administrator/Staff only, with a reason that goes on the audit trail.
        this.ctx.require('appointments.reopen');
        if (text.length < MIN_NOTE) throw apiError(400, 'One or more validation errors occurred.', { note: ['Explain why the no-show is being reopened.'] });
        // The slot was released when the no-show was recorded; someone else may have taken it since.
        this.assertFree(a.doctorId, a.patientId, new Date(a.startUtc).getTime(), new Date(a.endUtc).getTime(), a.id);
      } else if (!nextStatuses(a.status).includes(status)) {
        throw apiError(409, `An appointment that is ${a.status.toLowerCase()} cannot become ${status.toLowerCase()}.`);
      }
      this.log(a, status, text || null);
      a.status = status;
      a.updatedAtUtc = new Date().toISOString();
      appointmentStore.persist();
      return structuredClone(a);
    });
  }

  slots(q: SlotQuery): Observable<Slot[]> {
    return this.ctx.run(() => {
      this.ctx.require('appointments.view');
      const out: Slot[] = [];
      const fromKey = cairoDateKey(q.fromUtc);
      const toMs = new Date(q.toUtc).getTime();
      const step = q.durationMinutes * 60000;
      const now = Date.now();
      for (let key = fromKey, guard = 0; guard < 14; key = addDays(key, 1), guard++) {
        if (new Date(cairoLocalToUtc(key, '00:00')).getTime() >= toMs) break;
        if (!WORK_DAYS.has(weekday(key))) continue;
        const open = new Date(cairoLocalToUtc(key, OPEN)).getTime();
        const close = new Date(cairoLocalToUtc(key, CLOSE)).getTime();
        for (let s = open; s + step <= close; s += step) {
          if (s < new Date(q.fromUtc).getTime() || s >= toMs) continue;
          const busy = appointmentStore.all().some((a) => a.id !== q.ignoreAppointmentId && a.doctorId === q.doctorId && isActive(a.status)
            && overlaps(s, s + step, new Date(a.startUtc).getTime(), new Date(a.endUtc).getTime()));
          out.push({ startUtc: new Date(s).toISOString(), endUtc: new Date(s + step).toISOString(), available: !busy && s > now });
        }
      }
      return out;
    });
  }

  retrySync(id: string): Observable<Appointment> {
    return this.ctx.run(() => {
      this.ctx.require('appointments.sync');
      const a = this.find(id);
      a.calendarSync = synced(a.id, a.status === 'Cancelled' ? 'Removed' : a.calendarSync.lastAction === 'Updated' ? 'Updated' : 'Created');
      appointmentStore.persist();
      return structuredClone(a);
    });
  }

  // ---- helpers ----

  private find(id: string): Appointment {
    const a = appointmentStore.find(id);
    if (!a) throw apiError(404, 'Appointment not found.');
    return a;
  }

  /** Who sees what: Patient = own, Radiologist = own as doctor, ReferringPhysician = their own as doctor, plus any they created before booking was restricted, Admin/Staff = all. */
  private visible(a: Appointment): boolean {
    const u = this.ctx.auth.user();
    if (!u) return false;
    if (u.role === 'Patient') return a.patientId === u.patientId;
    if (u.role === 'Radiologist') return a.doctorId === u.doctorId;
    if (u.role === 'ReferringPhysician') return a.doctorId === u.doctorId || a.createdByName === u.fullName;
    return true;
  }

  /** Append to the status trail (who, when, why). */
  private log(a: Appointment, status: AppointmentStatus, note: string | null) {
    const u = this.ctx.auth.user()!;
    (a.statusHistory ??= []).push({ status, changedAtUtc: new Date().toISOString(), changedByName: u.fullName, note });
  }

  private assertVisible(a: Appointment) {
    if (!this.visible(a)) throw apiError(403, 'Forbidden');
  }

  /** Admin/Staff manage everything; Patient/doctors only appointments they can see. */
  private mutable(id: string): Appointment {
    this.ctx.requireSignedIn();
    const a = this.find(id);
    if (!(this.ctx.auth.can('appointments.manage') || (this.ctx.auth.can('appointments.manageOwn') && this.visible(a)))) {
      throw apiError(403, 'Forbidden');
    }
    return a;
  }

  private validateWindow(startUtc: string, durationMinutes: number) {
    const start = new Date(startUtc).getTime();
    if (Number.isNaN(start)) throw apiError(400, 'One or more validation errors occurred.', { startUtc: ['Choose a start time.'] });
    if (start <= Date.now()) throw apiError(400, 'One or more validation errors occurred.', { startUtc: ['The start time must be in the future.'] });
    const key = cairoDateKey(startUtc);
    const t = cairoTimeKey(startUtc);
    if (!WORK_DAYS.has(weekday(key)) || t < OPEN || cairoTimeKey(new Date(start + durationMinutes * 60000)) > CLOSE) {
      throw apiError(409, 'That time is outside the doctor\'s working hours (Sunday to Thursday, 09:00 to 17:00).');
    }
  }

  private assertFree(doctorId: string, patientId: string, start: number, end: number, ignoreId?: string) {
    for (const a of appointmentStore.all()) {
      if (a.id === ignoreId || !isActive(a.status)) continue;
      if (!overlaps(start, end, new Date(a.startUtc).getTime(), new Date(a.endUtc).getTime())) continue;
      const when = formatCairo(a.startUtc, 'time');
      if (a.doctorId === doctorId) throw apiError(409, `${a.doctorName} already has an appointment at ${when}. Choose another time.`);
      if (a.patientId === patientId) throw apiError(409, `${a.patientName} already has an appointment at ${when} with ${a.doctorName}.`);
    }
  }
}
