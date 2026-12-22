import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { HttpAppointmentsService } from './http-appointments.service';
import { DoctorSchedulingService } from './doctor-scheduling.service';
import { GoogleCalendarService } from './google-calendar.service';
import { HttpDoctorsService } from '../doctors/http-doctors.service';

describe('Appointment backend contracts', () => {
  let http: HttpTestingController;
  const base = environment.apiBaseUrl;
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), HttpAppointmentsService, HttpDoctorsService] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('posts the existing booking JSON and preserves status history and sync metadata', () => {
    const body = { patientId: 'patient-id', doctorId: 'doctor-id', startUtc: '2030-01-07T08:00:00Z', durationMinutes: 30, reason: 'Follow-up', notes: null };
    const response = { ...body, id: 'appointment-id', status: 'Scheduled', statusHistory: [{ status: 'Scheduled', note: 'Booked' }], calendarSync: { status: 'Pending' } };
    let received: unknown;
    TestBed.inject(HttpAppointmentsService).create(body).subscribe(value => received = value);
    const request = http.expectOne(`${base}/appointments`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(body);
    request.flush(response);
    expect(received).toEqual(response);
  });

  it('passes the ignored appointment and UTC window to doctor availability', () => {
    TestBed.inject(HttpAppointmentsService).slots({ doctorId: 'doctor-id', fromUtc: '2030-01-07T07:00:00Z', toUtc: '2030-01-07T15:00:00Z', durationMinutes: 30, ignoreAppointmentId: 'appointment-id' }).subscribe();
    const request = http.expectOne(r => r.url === `${base}/doctors/doctor-id/availability`);
    expect(request.request.params.get('ignoreAppointmentId')).toBe('appointment-id');
    expect(request.request.params.get('durationMinutes')).toBe('30');
    expect(request.request.params.get('fromUtc')).toBe('2030-01-07T07:00:00Z');
    request.flush([]);
  });

  it('uses the staff working-hours and time-off endpoints', () => {
    const service = TestBed.inject(DoctorSchedulingService);
    const hours = [{ dayOfWeek: 'Monday' as const, startLocal: '09:00:00', endLocal: '17:00:00' }];
    service.replaceWorkingHours('doctor-id', hours).subscribe();
    const replace = http.expectOne(`${base}/doctors/doctor-id/working-hours`);
    expect(replace.request.method).toBe('PUT'); expect(replace.request.body).toEqual({ hours }); replace.flush({ hours });
    const timeOff = { startUtc: '2030-01-07T10:00:00Z', endUtc: '2030-01-07T11:00:00Z', reason: null };
    service.addTimeOff('doctor-id', timeOff).subscribe();
    const add = http.expectOne(`${base}/doctors/doctor-id/time-off`);
    expect(add.request.method).toBe('POST'); expect(add.request.body).toEqual(timeOff); add.flush({ id: 'timeoff-id', ...timeOff });
    service.deleteTimeOff('doctor-id', 'timeoff-id').subscribe();
    const remove = http.expectOne(`${base}/doctors/doctor-id/time-off/timeoff-id`);
    expect(remove.request.method).toBe('DELETE'); remove.flush(null);
  });

  it('connects and disconnects the authenticated doctor without sending another doctor ID', () => {
    const service = TestBed.inject(GoogleCalendarService);
    service.status().subscribe(); http.expectOne(`${base}/doctors/me/google-calendar`).flush({ enabled: true, connected: false, requiresReconnection: false });
    service.connect().subscribe();
    const connect = http.expectOne(`${base}/doctors/me/google-calendar/connect`);
    expect(connect.request.method).toBe('POST'); expect(connect.request.body).toBeNull(); connect.flush({ authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth' });
    service.disconnect().subscribe();
    const disconnect = http.expectOne(`${base}/doctors/me/google-calendar`);
    expect(disconnect.request.method).toBe('DELETE'); disconnect.flush(null);
  });

  it('sends doctor creation as JSON and returns the one-time password to the UI', () => {
    const input = { fullName: 'Dr Test', specialty: 'Internal Medicine', bio: 'Test doctor', yearsOfExperience: 5, email: 'doctor@example.com', role: 'ReferringPhysician' as const, photo: null };
    let password: string | undefined;
    TestBed.inject(HttpDoctorsService).create(input).subscribe(doctor => password = doctor.temporaryPassword);
    const request = http.expectOne(`${base}/doctors`);
    expect(request.request.body).not.toBeInstanceOf(FormData);
    expect(request.request.body).not.toHaveProperty('photo');
    request.flush({ id: 'doctor-id', ...input, temporaryPassword: 'temporary-test-password' });
    expect(password).toBe('temporary-test-password');
  });
});
