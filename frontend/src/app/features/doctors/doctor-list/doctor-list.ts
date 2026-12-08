import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { DoctorsService } from '../../../core/doctors/doctors.service';
import { Doctor } from '../../../core/models';
import { NoticeService } from '../../../core/notice.service';
import { ConfirmDialog } from '../../../shared/confirm-dialog/confirm-dialog';
import { PatientAvatar } from '../../../shared/patient-avatar/patient-avatar';

@Component({
  selector: 'app-doctor-list',
  imports: [RouterLink, PatientAvatar, ConfirmDialog],
  templateUrl: './doctor-list.html',
  styleUrl: './doctor-list.css',
})
export class DoctorList {
  private readonly api = inject(DoctorsService);
  private readonly notices = inject(NoticeService);
  protected readonly auth = inject(AuthService);

  protected readonly doctors = signal<Doctor[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly search = signal('');
  protected readonly specialty = signal('');
  protected readonly toDelete = signal<Doctor | null>(null);
  protected readonly deleting = signal(false);
  protected readonly actionError = signal<string | null>(null);

  protected readonly loading = computed(() => this.doctors() === null && !this.failed());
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

  constructor() {
    this.load();
  }

  private load() {
    this.api.list().subscribe({
      next: (d) => this.doctors.set(d),
      error: () => this.failed.set(true),
    });
  }

  protected onSearch(ev: Event) {
    this.search.set((ev.target as HTMLInputElement).value);
  }

  protected onSpecialty(ev: Event) {
    this.specialty.set((ev.target as HTMLSelectElement).value);
  }

  protected askDelete(d: Doctor) {
    if (this.auth.canManageDoctors()) this.toDelete.set(d);
  }

  protected cancelDelete() {
    if (!this.deleting()) this.toDelete.set(null);
  }

  protected confirmDelete() {
    const d = this.toDelete();
    if (!d) return;
    this.deleting.set(true);
    this.actionError.set(null);
    this.api.delete(d.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.toDelete.set(null);
        this.notices.show(`${d.fullName} was deleted.`);
        this.doctors.update((list) => (list ?? []).filter((x) => x.id !== d.id));
      },
      error: (err) => {
        this.deleting.set(false);
        this.toDelete.set(null);
        // 401 / 403 are already handled globally (sign-out / toast)
        if (err?.status !== 401 && err?.status !== 403) {
          this.actionError.set(err?.error?.title ?? 'Could not delete the doctor.');
        }
      },
    });
  }
}
