import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { Patient } from '../../../core/models';
import { PatientsService } from '../../../core/patients/patients.service';
import { PatientAvatar } from '../../../shared/patient-avatar/patient-avatar';

/** Read-only view of one patient. Everyone who can open the list can open this. */
@Component({
  selector: 'app-patient-detail',
  imports: [DatePipe, RouterLink, PatientAvatar],
  templateUrl: './patient-detail.html',
  styleUrl: './patient-detail.css',
})
export class PatientDetail {
  private readonly api = inject(PatientsService);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  protected readonly auth = inject(AuthService);

  protected readonly patient = signal<Patient | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly error = signal<string | null>(null);

  constructor() {
    this.api.get(this.id).subscribe({
      next: (p) => {
        this.patient.set(p);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        if (err?.status === 404) this.notFound.set(true);
        else if (err?.status !== 401 && err?.status !== 403) this.error.set('Could not load the patient. Try again.');
      },
    });
  }
}
