import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { features } from '../features';
import { addDays, cairoDayStartUtc, cairoToday, monthsUpTo } from '../time';
import { DashboardStats } from './dashboard.models';
import { HttpDashboardService } from './http-dashboard.service';

describe('dashboard count endpoints', () => {
  let http: HttpTestingController;
  const base = environment.apiBaseUrl;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), HttpDashboardService] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('is available when the module talks to the real API', () => expect(features.dashboard).toBe(true));

  it('combines the counters and applies the period only to the status and modality charts', () => {
    const from = '2026-01-01T00:00:00.000Z';
    const today = cairoToday();
    const months = monthsUpTo(today, 6);
    const dayStart = cairoDayStartUtc(today);
    let stats: DashboardStats | undefined;
    TestBed.inject(HttpDashboardService).stats({ from }).subscribe((s) => (stats = s));

    http.expectOne(`${base}/patients/count`).flush(12);
    http.expectOne(`${base}/doctors/count`).flush(4);
    http.expectOne(`${base}/exams/count`).flush(3);

    const todayRequest = http.expectOne((r) => r.url === `${base}/appointments/count/status` && r.params.get('from') === dayStart);
    expect(todayRequest.request.params.get('to')).toBe(cairoDayStartUtc(addDays(today, 1)));
    todayRequest.flush([{ key: 'Scheduled', count: 2 }, { key: 'Completed', count: 1 }, { key: 'Cancelled', count: 5 }]);

    const completed = http.expectOne((r) => r.url === `${base}/appointments/count/date`);
    expect(completed.request.params.get('status')).toBe('Completed');
    expect(completed.request.params.get('from')).toBe(`${months[0]}-01`);
    expect(completed.request.params.get('to')).toBe(today);
    completed.flush([{ date: `${months[0]}-01`, count: 2 }, { date: `${months[0]}-20`, count: 3 }, { date: `${months[5]}-01`, count: 1 }]);

    http.expectOne((r) => r.url === `${base}/appointments/count/status` && r.params.get('from') === from).flush([{ key: 'NoShow', count: 7 }]);
    http.expectOne((r) => r.url === `${base}/exams/count/status` && r.params.get('from') === from).flush([{ key: 'Pending', count: 6 }]);
    http.expectOne((r) => r.url === `${base}/exams/count/modality` && r.params.get('from') === from).flush([{ key: 'CT', count: 9 }]);
    http.expectOne((r) => r.url === `${base}/contactmessages/search` && r.params.get('status') === 'Pending').flush({ items: [], totalCount: 8 });

    expect(stats!.totals).toEqual({ patients: 12, doctors: 4, appointmentsToday: 3, pendingExams: 3, openInquiries: 8 });
    expect(stats!.completedVisitsByMonth.map((m) => m.count)).toEqual([5, 0, 0, 0, 0, 1]);
    expect(stats!.appointmentsByStatus).toContainEqual({ key: 'NoShow', count: 7 });
    expect(stats!.appointmentsByStatus).toContainEqual({ key: 'Scheduled', count: 0 });
    expect(stats!.examsByStatus[0]).toEqual({ key: 'Pending', count: 6 });
    expect(stats!.examsByModality).toContainEqual({ key: 'CT', count: 9 });
  });

  it('lists months across a year boundary, oldest first', () => {
    expect(monthsUpTo('2027-02-15', 4)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });
});
