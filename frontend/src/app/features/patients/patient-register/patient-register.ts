import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { PatientInput } from '../../../core/models';
import { NoticeService } from '../../../core/notice.service';
import { PatientsService } from '../../../core/patients/patients.service';
import { PatientForm } from '../patient-form/patient-form';

@Component({
  selector: 'app-patient-register',
  imports: [PatientForm],
  templateUrl: './patient-register.html',
})
export class PatientRegister {
  private readonly api = inject(PatientsService);
  private readonly router = inject(Router);
  private readonly notices = inject(NoticeService);

  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly serverErrors = signal<Record<string, string[]>>({});

  protected save(input: PatientInput) {
    this.saving.set(true);
    this.error.set(null);
    this.serverErrors.set({});

    this.api.create(input).subscribe({
      next: p => {
        this.notices.show(`Registered ${p.fullName}.`);
        this.router.navigate(['/patients']);
      },
      error: err => {
        this.saving.set(false);
        if (err?.status === 400 && err.error?.errors) this.serverErrors.set(err.error.errors);
        else if (err?.status !== 401 && err?.status !== 403) {
          // 401 / 403 are already handled globally (sign-out / toast)
          this.error.set(err?.status === 413 ? 'The request is too large. Choose a smaller photo.' : (err?.error?.title ?? 'Something went wrong. Try again.'));
        }
      },
    });
  }

  protected cancel() {
    this.router.navigate(['/patients']);
  }
}