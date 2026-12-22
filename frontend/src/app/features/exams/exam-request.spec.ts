import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AppointmentsService } from '../../core/appointments/appointments.service';
import { DoctorsService } from '../../core/doctors/doctors.service';
import { ExamsService } from '../../core/exams/exams.service';
import { HttpExamsService } from '../../core/exams/http-exams.service';
import { PatientAccess } from '../../core/patients/patient-access.service';
import { PatientsService } from '../../core/patients/patients.service';
import { ExamRequest } from './exam-request';

describe('estimated cost when requesting an exam', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
      { provide: ExamsService, useClass: HttpExamsService }, { provide: DoctorsService, useValue: { list: () => of([]) } },
      { provide: AppointmentsService, useValue: {} }, { provide: PatientsService, useValue: {} }, { provide: PatientAccess, useValue: {} }] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  function open() {
    const fixture = TestBed.createComponent(ExamRequest);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el, cost: () => el.querySelector('[data-testid="estimated-cost"]')!.textContent!, prices: http.expectOne(`${environment.apiBaseUrl}/exams/prices`) };
  }

  it('shows the price from the API and follows the selected modality', () => {
    const { fixture, el, cost, prices } = open();
    expect(cost()).toContain('Loading');
    prices.flush([{ modality: 'MRI', estimatedPrice: 4321, currency: 'EGP' }, { modality: 'XRay', estimatedPrice: 250, currency: 'EGP' }]);
    fixture.detectChanges();
    expect(cost()).toContain('Estimated cost for MRI: EGP 4,321');

    const select = el.querySelector<HTMLSelectElement>('select[name="modality"]')!;
    select.value = 'XRay';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(cost()).toContain('Estimated cost for X-ray: EGP 250');
  });

  it('keeps the form usable when prices cannot be loaded', () => {
    const { fixture, el, cost, prices } = open();
    prices.flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(cost()).toContain('not available');
    expect(el.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
  });
});
