import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, forkJoin, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { APPOINTMENT_STATUSES } from '../appointments/appointment.models';
import { EXAM_STATUSES, MODALITIES } from '../exams/exam.models';
import { PagedResult } from '../models';
import { queryRecord } from '../paging';
import { addDays, cairoDayStartUtc, cairoToday, monthsUpTo } from '../time';
import { CountBy, DashboardQuery, DashboardStats } from './dashboard.models';
import { DashboardService } from './dashboard.service';

/** Builds the dashboard from the Administrator-only `count` endpoints of each controller. */
@Injectable()
export class HttpDashboardService extends DashboardService {
  private readonly http = inject(HttpClient);

  stats(q: DashboardQuery): Observable<DashboardStats> {
    const today = cairoToday();
    const months = monthsUpTo(today, 6);
    const period = queryRecord({ from: q.from, to: q.to });

    return forkJoin({
      patients: this.get<number>('patients/count'),
      doctors: this.get<number>('doctors/count'),
      examsInProgress: this.get<number>('exams/count'),
      today: this.get<CountBy[]>('appointments/count/status', {
        from: cairoDayStartUtc(today), to: cairoDayStartUtc(addDays(today, 1)),
      }),
      completed: this.get<{ date: string; count: number }[]>('appointments/count/date', {
        status: 'Completed', from: `${months[0]}-01`, to: today,
      }),
      appointments: this.get<CountBy[]>('appointments/count/status', period),
      examStatus: this.get<CountBy[]>('exams/count/status', period),
      examModality: this.get<CountBy[]>('exams/count/modality', period),
      inquiries: this.get<PagedResult<unknown>>('contactmessages/search', { status: 'Pending', page: '1', pageSize: '1' }),
    }).pipe(map((r): DashboardStats => ({
      totals: {
        patients: r.patients,
        doctors: r.doctors,
        appointmentsToday: sum(r.today.filter((c) => c.key !== 'Cancelled')),
        pendingExams: r.examsInProgress,
        openInquiries: r.inquiries.totalCount,
      },
      appointmentsByStatus: fill(APPOINTMENT_STATUSES, r.appointments),
      completedVisitsByMonth: months.map((key) => ({ key, count: sum(r.completed.filter((d) => d.date.startsWith(key))) })),
      examsByStatus: fill(EXAM_STATUSES, r.examStatus),
      examsByModality: fill(MODALITIES, r.examModality),
      generatedAtUtc: new Date().toISOString(),
    })));
  }

  private get<T>(path: string, params: Record<string, string> = {}): Observable<T> {
    return this.http.get<T>(`${environment.apiBaseUrl}/${path}`, { params });
  }
}

const sum = (rows: readonly { count: number }[]) => rows.reduce((total, r) => total + r.count, 0);

/** The API omits empty groups; the charts show every known key in a fixed order. */
const fill = (keys: readonly string[], rows: readonly CountBy[]): CountBy[] =>
  keys.map((key) => ({ key, count: rows.find((r) => r.key === key)?.count ?? 0 }));
