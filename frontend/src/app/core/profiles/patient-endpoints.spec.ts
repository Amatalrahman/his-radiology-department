import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { HttpPatientsService } from '../patients/http-patients.service';
import { HttpProfilesService } from './http-profiles.service';
import { HttpUsersService } from '../users/http-users.service';
import { HttpDashboardService } from '../dashboard/http-dashboard.service';

describe('current patient API contracts', () => {
  let http: HttpTestingController;
  const base = environment.apiBaseUrl;
  const patient = { id: 'patient', fullName: 'Patient', dateOfBirth: '2000-01-01', gender: 'Male',
    phoneNumber: '01012345678', email: 'patient@example.com', address: 'Cairo' };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(),
      HttpPatientsService, HttpProfilesService, HttpUsersService, HttpDashboardService] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('loads the signed-in patient through /patients/me', () => {
    let phone = '';
    TestBed.inject(HttpPatientsService).getMine().subscribe(p => phone = p.phone);
    http.expectOne(`${base}/patients/me`).flush(patient);
    expect(phone).toBe(patient.phoneNumber);
  });

  it('patches only supported own-contact fields and reloads /me after a 204', () => {
    let address: string | null = null;
    TestBed.inject(HttpPatientsService).updateOwnContact('patient', { phone: '01012345678', address: '' })
      .subscribe(p => address = p.address);
    const request = http.expectOne(`${base}/patients/me`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ phoneNumber: '01012345678', address: '' });
    request.flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne(`${base}/patients/me`).flush({ ...patient, address: '' });
    expect(address).toBe('');
    http.expectNone(`${base}/patients/patient`);
  });

  it('reads and writes history using entryDate, title and notes', () => {
    const api = TestBed.inject(HttpProfilesService);
    const input = { entryDate: '2026-01-01', title: 'Follow-up', notes: 'Review scan' };
    const entry = { ...input, id: 'entry', patientId: 'patient', recordedByUserId: null, createdAtUtc: '', updatedAtUtc: null };
    let title = '';
    api.listHistory('patient').subscribe(rows => title = rows[0].title);
    http.expectOne(`${base}/patients/patient/history`).flush([entry]);
    expect(title).toBe('Follow-up');
    api.addHistory('patient', input).subscribe();
    const create = http.expectOne(`${base}/patients/patient/history`);
    expect(create.request.method).toBe('POST'); expect(create.request.body).toEqual(input); create.flush(entry);
    api.updateHistory('patient', 'entry', { ...input, notes: null }).subscribe();
    const update = http.expectOne(`${base}/patients/patient/history/entry`);
    expect(update.request.method).toBe('PUT'); expect(update.request.body.notes).toBeNull(); update.flush(entry);
    api.deleteHistory('patient', 'entry').subscribe();
    const remove = http.expectOne(`${base}/patients/patient/history/entry`);
    expect(remove.request.method).toBe('DELETE'); remove.flush(null, { status: 204, statusText: 'No Content' });
  });

  it('does not issue requests for unavailable user and dashboard APIs', () => {
    let failures = 0;
    const error = (e: { status: number }) => { expect(e.status).toBe(501); failures++; };
    TestBed.inject(HttpUsersService).get('user').subscribe({ error });
    TestBed.inject(HttpDashboardService).stats({}).subscribe({ error });
    expect(failures).toBe(2);
    http.expectNone(() => true);
  });
});
