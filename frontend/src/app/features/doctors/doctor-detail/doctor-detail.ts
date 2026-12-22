import { Component, inject, signal } from '@angular/core';
import { errorMessage } from '../../../core/http-errors';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { features } from '../../../core/features';
import { NoticeService } from '../../../core/notice.service';
import { ConfirmDialog } from '../../../shared/confirm-dialog/confirm-dialog';
import { DoctorsService } from '../../../core/doctors/doctors.service';
import { DOCTOR_KIND_LABEL, doctorKind } from '../../../core/doctors/doctor-kind';
import { Doctor } from '../../../core/models';
import { PatientAvatar } from '../../../shared/patient-avatar/patient-avatar';
import { modes } from '../../../core/modes';

@Component({
  selector: 'app-doctor-detail',
  imports: [RouterLink, PatientAvatar, ConfirmDialog],
  templateUrl: './doctor-detail.html',
  styleUrl: './doctor-detail.css',
})
export class DoctorDetail {
  protected readonly kindLabel = DOCTOR_KIND_LABEL;
  protected readonly kindOf = doctorKind;
  private readonly api = inject(DoctorsService);
  private readonly router = inject(Router);
  private readonly notices = inject(NoticeService);
  protected readonly auth = inject(AuthService);
  protected readonly features = features;
  protected readonly liveAppointments = modes.appointments === 'http';
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  protected readonly doctor = signal<Doctor | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly confirming = signal(false);
  protected readonly deleting = signal(false);

  constructor() {
    this.api.get(this.id).subscribe({
      next: (d) => {
        this.doctor.set(d);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        if (err?.status === 404) this.notFound.set(true);
        else this.error.set('Could not load this doctor. Try again later.');
      },
    });
  }

  protected confirmDelete() {
    const d = this.doctor();
    if (!d) return;
    this.deleting.set(true);
    this.actionError.set(null);
    this.api.delete(d.id).subscribe({
      next: () => {
        this.notices.show(`${d.fullName} was deleted.`);
        this.router.navigate(['/doctors']);
      },
      error: (err) => {
        this.deleting.set(false);
        this.confirming.set(false);
        // 401 / 403 are already handled globally (sign-out / toast)
        if (err?.status !== 401 && err?.status !== 403) {
          this.actionError.set(errorMessage(err, 'Could not delete the doctor.'));
        }
      },
    });
  }
}
