import { Component, inject, signal } from '@angular/core';
import { errorMessage } from '../../../core/http-errors';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DoctorsService } from '../../../core/doctors/doctors.service';
import { Doctor, DoctorInput } from '../../../core/models';
import { NoticeService } from '../../../core/notice.service';
import { DoctorForm } from '../doctor-form/doctor-form';

/** Administrator page for both /doctors/new (no id) and /doctors/:id/edit. */
@Component({
  selector: 'app-doctor-edit',
  imports: [DoctorForm, RouterLink],
  templateUrl: './doctor-edit.html',
})
export class DoctorEdit {
  private readonly api = inject(DoctorsService);
  private readonly router = inject(Router);
  private readonly notices = inject(NoticeService);

  protected readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id');
  protected readonly isEdit = this.id !== null;

  protected readonly doctor = signal<Doctor | null>(null);
  protected readonly loading = signal(this.isEdit);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly createdAccount = signal<Doctor | null>(null);
  protected readonly serverErrors = signal<Record<string, string[]>>({});

  constructor() {
    if (this.id) {
      this.api.get(this.id).subscribe({
        next: (d) => {
          this.doctor.set(d);
          this.loading.set(false);
        },
        error: (err) => {
          if (err?.status === 404) {
            this.notices.error('Doctor not found.');
            this.router.navigate(['/doctors']);
          } else {
            this.loading.set(false);
            if (err?.status !== 401 && err?.status !== 403) this.loadError.set('Could not load the doctor. Try again.');
          }
        },
      });
    }
  }

  protected save(input: DoctorInput) {
    this.saving.set(true);
    this.error.set(null);
    this.serverErrors.set({});

    const call = this.id ? this.api.update(this.id, input) : this.api.create(input);
    call.subscribe({
      next: (d) => {
        if (!this.isEdit && d.temporaryPassword) {
          this.saving.set(false);
          this.createdAccount.set(d);
          return;
        }
        this.notices.show(this.isEdit ? `Saved changes to ${d.fullName}.` : `Added ${d.fullName}.`);
        this.router.navigate(['/doctors', d.id]);
      },
      error: (err) => {
        this.saving.set(false);
        if (err?.status === 400 && err.error?.errors) this.serverErrors.set(err.error.errors);
        else if (err?.status === 404) {
          this.notices.error('Doctor not found.');
          this.router.navigate(['/doctors']);
        } else if (err?.status !== 401 && err?.status !== 403) {
          // 401 / 403 are already handled globally (sign-out / toast)
          this.error.set(errorMessage(err, 'Something went wrong. Try again.'));
        }
      },
    });
  }

  protected cancel() {
    this.router.navigate(this.id ? ['/doctors', this.id] : ['/doctors']);
  }
}
