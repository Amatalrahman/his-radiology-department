import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DoctorsService } from '../../../core/doctors/doctors.service';
import { Doctor } from '../../../core/models';
import { PatientAvatar } from '../../../shared/patient-avatar/patient-avatar';

@Component({
  selector: 'app-doctor-detail',
  imports: [RouterLink, PatientAvatar],
  templateUrl: './doctor-detail.html',
  styleUrl: './doctor-detail.css',
})
export class DoctorDetail {
  private readonly api = inject(DoctorsService);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';

  protected readonly doctor = signal<Doctor | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly error = signal<string | null>(null);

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
}
