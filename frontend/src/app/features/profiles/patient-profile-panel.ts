import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { errorMessage } from '../../core/http-errors';
import { NoticeService } from '../../core/notice.service';
import { BLOOD_TYPES, PatientProfile } from '../../core/profiles/profile.models';
import { ProfilesService } from '../../core/profiles/profiles.service';
import { CairoDatePipe } from '../../shared/cairo-date.pipe';

/** Extended patient profile (blood type, allergies, conditions, emergency contact, insurance). */
@Component({
  selector: 'app-patient-profile-panel',
  imports: [ReactiveFormsModule, CairoDatePipe],
  templateUrl: './patient-profile-panel.html',
})
export class PatientProfilePanel {
  private readonly api = inject(ProfilesService);
  private readonly fb = inject(FormBuilder);
  private readonly notice = inject(NoticeService);
  private readonly auth = inject(AuthService);

  readonly patientId = input.required<string>();
  protected readonly canEdit = computed(() => this.auth.can('profiles.edit'));
  protected readonly bloodTypes = BLOOD_TYPES;

  protected readonly profile = signal<PatientProfile | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly editing = signal(false);
  protected readonly saving = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    bloodType: [''], allergies: [''], chronicConditions: [''], emergencyContactName: [''],
    emergencyContactPhone: [''], insuranceProvider: [''], insuranceNumber: [''],
  });

  constructor() {
    effect(() => {
      const id = this.patientId();
      this.loading.set(true);
      this.error.set(null);
      this.api.getProfile(id).subscribe({
        next: (p) => { this.profile.set(p); this.loading.set(false); },
        error: (e) => { this.error.set(errorMessage(e, 'Could not load the extended profile.')); this.loading.set(false); },
      });
    });
  }

  protected edit() {
    const p = this.profile();
    this.form.reset({
      bloodType: p?.bloodType ?? '', allergies: p?.allergies ?? '', chronicConditions: p?.chronicConditions ?? '',
      emergencyContactName: p?.emergencyContactName ?? '', emergencyContactPhone: p?.emergencyContactPhone ?? '',
      insuranceProvider: p?.insuranceProvider ?? '', insuranceNumber: p?.insuranceNumber ?? '',
    });
    this.editing.set(true);
  }

  protected save() {
    const v = this.form.getRawValue();
    const orNull = (s: string) => s.trim() || null;
    this.saving.set(true);
    this.api.saveProfile(this.patientId(), {
      bloodType: (v.bloodType || null) as PatientProfile['bloodType'], allergies: orNull(v.allergies), chronicConditions: orNull(v.chronicConditions),
      emergencyContactName: orNull(v.emergencyContactName), emergencyContactPhone: orNull(v.emergencyContactPhone),
      insuranceProvider: orNull(v.insuranceProvider), insuranceNumber: orNull(v.insuranceNumber),
    }).subscribe({
      next: (p) => { this.profile.set(p); this.saving.set(false); this.editing.set(false); this.notice.show('Profile saved.', 'success'); },
      error: (e) => { this.saving.set(false); this.notice.error(errorMessage(e, 'Could not save the profile.')); },
    });
  }
}
