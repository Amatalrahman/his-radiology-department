import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Appointment } from '../../core/appointments/appointment.models';
import { appointmentScope } from '../../core/appointments/appointment-scope';
import { AppointmentsService } from '../../core/appointments/appointments.service';
import { AuthService } from '../../core/auth/auth.service';
import { cairoDayStartUtc, cairoToday } from '../../core/time';
import { StatusBadge } from '../../shared/status-badge/status-badge';
import { Patient } from '../../core/models';
import { PatientsService } from '../../core/patients/patients.service';
import { features } from '../../core/features';
import { CairoDatePipe } from '../../shared/cairo-date.pipe';
import { FilesPanel } from '../files/files-panel';
import { PatientHistoryPanel } from '../profiles/patient-history-panel';
import { PatientImagingHistory, PatientVisits } from '../profiles/patient-history-sections';
import { PatientContactCard } from './patient-contact-card';
import { PatientAppointmentsPanel, PatientExamsPanel } from '../profiles/patient-activity-panels';
import { PatientProfilePanel } from '../profiles/patient-profile-panel';
import { GoogleCalendarPanel } from '../appointments/google-calendar-panel';
import { modes } from '../../core/modes';

/** Placeholder profile page for any signed-in user. Patients also see their own record. */
@Component({
  selector: 'app-me',
  imports: [CairoDatePipe, RouterLink, StatusBadge, PatientProfilePanel, PatientHistoryPanel, PatientAppointmentsPanel, PatientExamsPanel, FilesPanel, PatientContactCard, PatientImagingHistory, PatientVisits, GoogleCalendarPanel],
  templateUrl: './me.html',
})
export class Me {
  protected readonly auth = inject(AuthService);
  private readonly patients = inject(PatientsService);
  private readonly appointments = inject(AppointmentsService);

  protected readonly features = features;
  protected readonly liveAppointments = modes.appointments === 'http';
  protected readonly user = this.auth.user;
  protected readonly isPatient = computed(() => this.auth.role() === 'Patient');
  protected readonly record = signal<Patient | null>(null);
  protected readonly recordError = signal<string | null>(null);
  /** Doctors (Radiologist, ReferringPhysician) see their own upcoming appointments here. */
  protected readonly scope = appointmentScope(this.auth.user());
  protected readonly isDoctor = computed(() => ['Radiologist', 'ReferringPhysician'].includes(this.auth.role() ?? ''));
  protected readonly myAppointments = signal<Appointment[] | null>(null);

  constructor() {
    if (this.isDoctor() && features.appointments && this.auth.can('appointments.view') && this.scope.doctorId) {
      this.appointments.list({ page: 1, pageSize: 5, doctorId: this.scope.doctorId, from: cairoDayStartUtc(cairoToday()) }).subscribe({
        next: (r) => this.myAppointments.set(r.items),
        error: () => this.myAppointments.set([]),
      });
    }
    const patientId = this.auth.user()?.patientId;
    if (this.isPatient() && patientId) {
      this.patients.get(patientId).subscribe({
        next: (p) => this.record.set(p),
        error: () => this.recordError.set('Your patient record could not be loaded.'),
      });
    }
  }
}
