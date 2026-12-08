import { Provider } from '@angular/core';
import { environment } from '../../environments/environment';
import { AuthService } from './auth/auth.service';
import { HttpAuthService } from './auth/http-auth.service';
import { MockAuthService } from './auth/mock-auth.service';
import { DoctorsService } from './doctors/doctors.service';
import { HttpDoctorsService } from './doctors/http-doctors.service';
import { MockDoctorsService } from './doctors/mock-doctors.service';
import { HttpInquiriesService } from './inquiries/http-inquiries.service';
import { InquiriesService } from './inquiries/inquiries.service';
import { MockInquiriesService } from './inquiries/mock-inquiries.service';
import { HttpPatientsService } from './patients/http-patients.service';
import { MockPatientsService } from './patients/mock-patients.service';
import { PatientsService } from './patients/patients.service';

/**
 * Binds each abstract service to its Mock or HTTP implementation using the flags in
 * src/environments/environment.ts. Components only ever inject the abstract class.
 */
export function provideDataServices(): Provider[] {
  const { mocks } = environment;
  const flags = Object.values(mocks);
  if (flags.some(Boolean) && !flags.every(Boolean)) {
    throw new Error('Use either all real services or all mock services; mixed modes are unsupported.');
  }
  return [
    { provide: AuthService, useClass: mocks.auth ? MockAuthService : HttpAuthService },
    { provide: PatientsService, useClass: mocks.patients ? MockPatientsService : HttpPatientsService },
    { provide: DoctorsService, useClass: mocks.doctors ? MockDoctorsService : HttpDoctorsService },
    { provide: InquiriesService, useClass: mocks.inquiries ? MockInquiriesService : HttpInquiriesService },
  ];
}
