import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Patient, PatientInput } from '../../../core/models';
import { NoticeService } from '../../../core/notice.service';
import { PatientsService } from '../../../core/patients/patients.service';
import { PatientForm } from '../patient-form/patient-form';

@Component({
  selector: 'app-patient-edit',
  imports: [PatientForm],
  templateUrl: './patient-edit.html',
})
export class PatientEdit {
  private readonly api = inject(PatientsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly notices = inject(NoticeService);

  private readonly id = this.route.snapshot.paramMap.get('id') ?? '';

  protected readonly patient = signal<Patient | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly serverErrors = signal<Record<string, string[]>>({});

  constructor() {
    this.api.get(this.id).subscribe({
      next: p => {
        this.patient.set(p);
        this.loading.set(false);
      },
      error: err => {
        if (err?.status === 404) {
          this.notices.show('Patient not found.');
          this.router.navigate(['/patients']);
        } else {
          this.loading.set(false);
          if (err?.status !== 401 && err?.status !== 403) this.loadError.set('Could not load the patient. Try again.');
        }
      },
    });
  }

  protected save(input: PatientInput) {
    this.saving.set(true);
    this.error.set(null);
    this.serverErrors.set({});

    this.api.update(this.id, input).subscribe({
      next: p => {
        this.notices.show(`Saved changes to ${p.fullName}.`);
        this.router.navigate(['/patients']);
      },
      error: err => {
        this.saving.set(false);
        if (err?.status === 400 && err.error?.errors) {
          this.serverErrors.set(err.error.errors);
          if (err.error.title?.startsWith('Patient details were saved')) this.error.set(err.error.title);
        }
        else if (err?.error?.title?.startsWith('Patient details were saved') && err?.status !== 401 && err?.status !== 403) {
          this.error.set(err.error.title);
        } else if (err?.status === 404) {
          this.notices.show('Patient not found.');
          this.router.navigate(['/patients']);
        } else if (err?.status !== 401 && err?.status !== 403) {
          this.error.set(err?.error?.title ?? 'Something went wrong. Try again.');
        }
      },
    });
  }

  protected cancel() {
    this.router.navigate(['/patients']);
  }
}