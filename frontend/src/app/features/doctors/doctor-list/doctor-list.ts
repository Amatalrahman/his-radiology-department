import { Component, computed, inject, signal } from '@angular/core';
import { errorMessage } from '../../../core/http-errors';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { DoctorsService } from '../../../core/doctors/doctors.service';
import { DOCTOR_KIND_HINT, DOCTOR_KIND_LABEL, DOCTOR_KIND_PLURAL, DoctorKind, doctorKind } from '../../../core/doctors/doctor-kind';
import { Doctor } from '../../../core/models';
import { NoticeService } from '../../../core/notice.service';
import { ConfirmDialog } from '../../../shared/confirm-dialog/confirm-dialog';
import { PatientAvatar } from '../../../shared/patient-avatar/patient-avatar';

const initialTab = (v: string | null): DoctorKind => (v === 'Radiologist' ? 'Radiologist' : 'ReferringPhysician');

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
  /** Referring physicians and radiologists are two separate directories (tabs), not one mixed list. */
  protected readonly tab = signal<DoctorKind>(initialTab(inject(ActivatedRoute).snapshot.queryParamMap.get('tab')));
  protected readonly kinds: readonly DoctorKind[] = ['ReferringPhysician', 'Radiologist'];
  protected readonly kindHint = DOCTOR_KIND_HINT;
  protected readonly kindLabel = DOCTOR_KIND_LABEL;
  protected readonly kindPlural = DOCTOR_KIND_PLURAL;
  protected readonly kindOf = doctorKind;
  protected readonly toDelete = signal<Doctor | null>(null);
  protected readonly deleting = signal(false);
  protected readonly actionError = signal<string | null>(null);

  protected readonly loading = computed(() => this.doctors() === null && !this.failed());
  protected readonly specialties = computed(() =>
    [...new Set((this.doctors() ?? []).filter((d) => doctorKind(d) === this.tab()).map((d) => d.specialty))].sort(),
  );
  protected readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    const sp = this.specialty();
    const k = this.tab();
    return (this.doctors() ?? []).filter(
      (d) => doctorKind(d) === k && (!sp || d.specialty === sp) && (!term || d.fullName.toLowerCase().includes(term)),
    );
  });
  /** Tab badges count the whole directory of that kind, not the filtered view. */
  protected readonly counts = computed(() => {
    const c: Record<DoctorKind, number> = { Radiologist: 0, ReferringPhysician: 0 };
    for (const d of this.doctors() ?? []) c[doctorKind(d)]++;
    return c;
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

  protected selectTab(k: DoctorKind) {
    this.tab.set(k);
    this.specialty.set(''); // a specialty from the other tab would match nobody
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
          this.actionError.set(errorMessage(err, 'Could not delete the doctor.'));
        }
      },
    });
  }
}
