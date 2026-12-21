import { Provider, Type } from '@angular/core';
import { AppointmentsService } from './appointments/appointments.service';
import { HttpAppointmentsService } from './appointments/http-appointments.service';
import { MockAppointmentsService } from './appointments/mock-appointments.service';
import { AuthService } from './auth/auth.service';
import { HttpAuthService } from './auth/http-auth.service';
import { MockAuthService } from './auth/mock-auth.service';
import { DICOM_VIEWER, DicomViewerProvider } from './files/dicom-viewer.provider';
import { DashboardService } from './dashboard/dashboard.service';
import { HttpDashboardService } from './dashboard/http-dashboard.service';
import { MockDashboardService } from './dashboard/mock-dashboard.service';
import { DoctorsService } from './doctors/doctors.service';
import { HttpDoctorsService } from './doctors/http-doctors.service';
import { MockDoctorsService } from './doctors/mock-doctors.service';
import { ExamsService } from './exams/exams.service';
import { HttpExamsService } from './exams/http-exams.service';
import { MockExamsService } from './exams/mock-exams.service';
import { FilesService } from './files/files.service';
import { HttpFilesService } from './files/http-files.service';
import { MockFilesService } from './files/mock-files.service';
import { HttpInquiriesService } from './inquiries/http-inquiries.service';
import { InquiriesService } from './inquiries/inquiries.service';
import { MockInquiriesService } from './inquiries/mock-inquiries.service';
import { assertValidModes, modes } from './modes';
import { HttpPatientsService } from './patients/http-patients.service';
import { MockPatientsService } from './patients/mock-patients.service';
import { PatientsService } from './patients/patients.service';
import { HttpProfilesService } from './profiles/http-profiles.service';
import { MockProfilesService } from './profiles/mock-profiles.service';
import { ProfilesService } from './profiles/profiles.service';
import { HttpUsersService } from './users/http-users.service';
import { MockUsersService } from './users/mock-users.service';
import { UsersService } from './users/users.service';

/**
 * Binds each abstract service to its Mock or HTTP implementation, per module, using
 * `environment.modes`. A module set to 'off' still gets the HTTP class (never called: its routes
 * and navigation are hidden by `featureGuard` / `features`).
 * Components only ever inject the abstract class.
 */
/**
 * The ONLY place that names a DICOM viewer component. To swap the mock for the real viewer:
 * set `modes.dicomViewer` to 'http' in the environment, then delete `features/files/viewers/mock/` and the 'mock' branch below.
 */
function dicomViewerProvider(): DicomViewerProvider | null {
  switch (modes.dicomViewer) {
    case 'mock':
      return { kind: 'builtin', load: () => import('../features/files/viewers/mock/mock-dicom-viewer').then((m) => m.MockDicomViewer) };
    case 'http':
      return { kind: 'external', load: () => import('../features/files/viewers/external/external-dicom-viewer').then((m) => m.ExternalDicomViewer) };
    default:
      return null;
  }
}

export function provideDataServices(): Provider[] {
  assertValidModes();
  const pick = (mode: 'mock' | 'http' | 'off', mock: Type<unknown>, http: Type<unknown>): Type<unknown> => (mode === 'mock' ? mock : http);
  return [
    { provide: AuthService, useClass: pick(modes.auth, MockAuthService, HttpAuthService) },
    { provide: PatientsService, useClass: pick(modes.patients, MockPatientsService, HttpPatientsService) },
    { provide: DoctorsService, useClass: pick(modes.doctors, MockDoctorsService, HttpDoctorsService) },
    { provide: InquiriesService, useClass: pick(modes.inquiries, MockInquiriesService, HttpInquiriesService) },
    { provide: UsersService, useClass: pick(modes.users, MockUsersService, HttpUsersService) },
    { provide: ProfilesService, useClass: pick(modes.profiles, MockProfilesService, HttpProfilesService) },
    { provide: AppointmentsService, useClass: pick(modes.appointments, MockAppointmentsService, HttpAppointmentsService) },
    { provide: ExamsService, useClass: pick(modes.exams, MockExamsService, HttpExamsService) },
    { provide: FilesService, useClass: pick(modes.files, MockFilesService, HttpFilesService) },
    { provide: DashboardService, useClass: pick(modes.dashboard, MockDashboardService, HttpDashboardService) },
    { provide: DICOM_VIEWER, useValue: dicomViewerProvider() },
  ];
}
