import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { DoctorsService } from '../../../core/doctors/doctors.service';
import { Doctor } from '../../../core/models';
import { PatientAvatar } from '../../../shared/patient-avatar/patient-avatar';

@Component({
  selector: 'app-doctor-list',
  imports: [RouterLink, PatientAvatar],
  templateUrl: './doctor-list.html',
  styleUrl: './doctor-list.css',
})
export class DoctorList {
  private readonly api = inject(DoctorsService);

  protected readonly failed = signal(false);
  protected readonly search = signal('');
  protected readonly specialty = signal('');

  private readonly doctors = toSignal(
    this.api.list().pipe(
      catchError(() => {
        this.failed.set(true);
        return of<Doctor[]>([]);
      }),
    ),
    { initialValue: null },
  );

  protected readonly loading = computed(() => this.doctors() === null);
  protected readonly specialties = computed(() =>
    [...new Set((this.doctors() ?? []).map((d) => d.specialty))].sort(),
  );
  protected readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    const sp = this.specialty();
    return (this.doctors() ?? []).filter(
      (d) => (!sp || d.specialty === sp) && (!term || d.fullName.toLowerCase().includes(term)),
    );
  });

  protected onSearch(ev: Event) {
    this.search.set((ev.target as HTMLInputElement).value);
  }

  protected onSpecialty(ev: Event) {
    this.specialty.set((ev.target as HTMLSelectElement).value);
  }
}
