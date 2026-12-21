import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { APPOINTMENT_STATUSES } from '../appointments/appointment.models';
import { appointmentStore } from '../appointments/mock-appointments.service';
import { DoctorsService } from '../doctors/doctors.service';
import { EXAM_STATUSES, MODALITIES } from '../exams/exam.models';
import { examStore } from '../exams/mock-exams.service';
import { inquiryStore } from '../inquiries/mock-inquiries.service';
import { mockContext } from '../mock/mock-base';
import { PatientsService } from '../patients/patients.service';
import { cairoDateKey, cairoToday } from '../time';
import { DashboardQuery, DashboardStats } from './dashboard.models';
import { DashboardService } from './dashboard.service';

const monthKey = (iso: string) => cairoDateKey(iso).slice(0, 7);

@Injectable()
export class MockDashboardService extends DashboardService {
  private readonly ctx = mockContext();
  private readonly patients = inject(PatientsService);
  private readonly doctors = inject(DoctorsService);

  stats(q: DashboardQuery): Observable<DashboardStats> {
    return this.ctx.runAsync(async () => {
      this.ctx.require('dashboard.view');
      const [pat, docs] = await Promise.all([
        firstValueFrom(this.patients.list({ page: 1, pageSize: 1 })), firstValueFrom(this.doctors.list()),
      ]);
      const from = q.from ? new Date(q.from).getTime() : -Infinity;
      const to = q.to ? new Date(q.to).getTime() : Infinity;
      const inRange = (iso: string) => new Date(iso).getTime() >= from && new Date(iso).getTime() < to;
      const appts = appointmentStore.all().filter((a) => inRange(a.startUtc));
      const exams = examStore.all().filter((e) => inRange(e.requestedAtUtc));
      const today = cairoToday();

      // last 6 Cairo months, zero-filled, oldest first
      const months: string[] = [];
      const [y, m] = today.split('-').map(Number);
      for (let i = 5; i >= 0; i--) {
        const d = new Date(Date.UTC(y, m - 1 - i, 1));
        months.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
      }
      return {
        totals: {
          patients: pat.totalCount, doctors: docs.length,
          appointmentsToday: appointmentStore.all().filter((a) => cairoDateKey(a.startUtc) === today && a.status !== 'Cancelled').length,
          pendingExams: examStore.all().filter((e) => e.status !== 'ReportFinalized').length,
          openInquiries: inquiryStore.all().filter((i) => i.status !== 'Resolved').length,
        },
        appointmentsByStatus: APPOINTMENT_STATUSES.map((s) => ({ key: s, count: appts.filter((a) => a.status === s).length })),
        completedVisitsByMonth: months.map((k) => ({
          key: k, count: appointmentStore.all().filter((a) => a.status === 'Completed' && monthKey(a.startUtc) === k).length,
        })),
        examsByStatus: EXAM_STATUSES.map((s) => ({ key: s, count: exams.filter((e) => e.status === s).length })),
        examsByModality: MODALITIES.map((s) => ({ key: s, count: exams.filter((e) => e.modality === s).length })),
        generatedAtUtc: new Date().toISOString(),
      } satisfies DashboardStats;
    });
  }
}
