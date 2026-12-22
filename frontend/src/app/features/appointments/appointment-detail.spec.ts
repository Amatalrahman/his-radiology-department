import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Appointment } from '../../core/appointments/appointment.models';
import { AppointmentsService } from '../../core/appointments/appointments.service';
import { AuthService } from '../../core/auth/auth.service';
import { hasCapability } from '../../core/capabilities';
import { NoticeService } from '../../core/notice.service';
import { AppointmentDetail } from './appointment-detail';

describe('Appointment detail integration', () => {
  const appointment = {
    id: 'appointment-id', patientId: 'patient-id', patientName: 'Patient', doctorId: 'doctor-id', doctorName: 'Doctor',
    startUtc: '2030-01-07T08:00:00Z', endUtc: '2030-01-07T08:30:00Z', status: 'Scheduled', reason: 'Follow-up', notes: null,
    cancellationReason: null, createdByName: 'Staff', createdAtUtc: '2030-01-01T00:00:00Z', updatedAtUtc: null, statusHistory: [],
    calendarSync: { provider: 'GoogleCalendar', status: 'Pending', eventId: null, eventUrl: null, lastAction: null, lastSyncedAtUtc: null, error: null },
  } satisfies Appointment;
  let api: { get: ReturnType<typeof vi.fn>; slots: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2030-01-07T07:00:00Z'));
    api = { get: vi.fn(() => of(appointment)), slots: vi.fn(() => of([])) };
  });
  afterEach(() => { TestBed.resetTestingModule(); vi.useRealTimers(); });

  function create(role = 'Staff') {
    TestBed.configureTestingModule({ imports: [AppointmentDetail], providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: appointment.id }) } } },
      { provide: AppointmentsService, useValue: api },
      { provide: AuthService, useValue: { can: (cap: Parameters<typeof hasCapability>[1]) => hasCapability(role, cap), user: () => ({ id: 'account-id', role, doctorId: 'doctor-id' }) } },
      { provide: NoticeService, useValue: { show: vi.fn(), error: vi.fn() } },
    ] });
    const fixture = TestBed.createComponent(AppointmentDetail); fixture.detectChanges(); return fixture;
  }

  it('refreshes Pending syncs and stops polling after Synced or component destruction', async () => {
    const fixture = create();
    api.get.mockReturnValue(of({ ...appointment, calendarSync: { ...appointment.calendarSync, status: 'Synced' } }));
    await vi.advanceTimersByTimeAsync(3000); fixture.detectChanges();
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.textContent).toContain('up to date');
    await vi.advanceTimersByTimeAsync(10000); fixture.detectChanges();
    expect(api.get).toHaveBeenCalledTimes(2);
    fixture.destroy(); await vi.advanceTimersByTimeAsync(10000);
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('keeps appointment content and retries polling after a transient refresh failure', async () => {
    const fixture = create();
    api.get.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 503 })));
    await vi.advanceTimersByTimeAsync(3000); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Follow-up');
    expect(fixture.nativeElement.textContent).toContain('server had a problem');
    api.get.mockReturnValue(of({ ...appointment, calendarSync: { ...appointment.calendarSync, status: 'Failed', error: 'Provider unavailable' } }));
    await vi.advanceTimersByTimeAsync(3000); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Provider unavailable');
    expect(fixture.nativeElement.textContent).toContain('Retry sync');
  });

  it('shows assigned appointments to doctors without mutation controls', () => {
    const fixture = create('ReferringPhysician');
    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Follow-up');
    expect(text).not.toContain('Cancel appointment'); expect(text).not.toContain('Reschedule');
    expect(text).not.toContain('Mark no-show'); expect(text).not.toContain('Check in');
  });
});
