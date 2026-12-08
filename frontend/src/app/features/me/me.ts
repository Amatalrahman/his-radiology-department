import { DatePipe } from '@angular/common';
import { environment } from '../../../environments/environment';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { Patient } from '../../core/models';
import { PatientsService } from '../../core/patients/patients.service';

/** Placeholder profile page for any signed-in user. Patients also see their own record. */
@Component({
  selector: 'app-me',
  imports: [DatePipe, RouterLink],
  templateUrl: './me.html',
})
export class Me {
  protected readonly auth = inject(AuthService);
  private readonly patients = inject(PatientsService);

  protected readonly user = this.auth.user;
  protected readonly isPatient = computed(() => this.auth.role() === 'Patient');
  protected readonly mockPatientRecords = environment.mocks.patients;
  protected readonly record = signal<Patient | null>(null);
  protected readonly recordError = signal<string | null>(null);

  constructor() {
    const patientId = this.auth.user()?.patientId;
    if (environment.mocks.patients && this.isPatient() && patientId) {
      this.patients.get(patientId).subscribe({
        next: (p) => this.record.set(p),
        error: () => this.recordError.set('Your patient record could not be loaded.'),
      });
    }
  }
}
