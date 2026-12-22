import { Component, OnDestroy, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Doctor, DoctorInput } from '../../../core/models';
import { DEFAULT_DOCTOR_ROLE, ROLE_OPTIONS, Role, isRole } from '../../../core/roles';
import { PatientAvatar } from '../../../shared/patient-avatar/patient-avatar';
import { isMock } from '../../../core/modes';
import { firstMessage } from '../../../shared/validators';

type Field = 'fullName' | 'specialty' | 'email' | 'yearsOfExperience' | 'role' | 'bio';

const MESSAGES: Record<Field, Record<string, string>> = {
  fullName: {
    required: 'Full name is required.',
    minlength: 'Full name must be at least 2 characters.',
    maxlength: 'Full name must be 200 characters or fewer.',
  },
  specialty: { required: 'Specialty is required.', maxlength: 'Specialty must be 200 characters or fewer.' },
  email: {
    required: 'Email is required.',
    email: 'Enter a valid email address.',
    maxlength: 'Email must be 256 characters or fewer.',
  },
  yearsOfExperience: {
    required: 'Years of experience is required.',
    min: 'Years of experience cannot be negative.',
    max: 'Years of experience must be 70 or fewer.',
    pattern: 'Enter a whole number.',
  },
  role: { required: 'Choose a role.', invalidRole: 'Choose one of the listed roles.' },
  bio: { required: 'Bio is required.', maxlength: 'Bio must be 2000 characters or fewer.' },
};

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 2 * 1024 * 1024;

@Component({
  selector: 'app-doctor-form',
  imports: [ReactiveFormsModule, PatientAvatar],
  templateUrl: './doctor-form.html',
  styleUrl: './doctor-form.css',
})
export class DoctorForm implements OnInit, OnDestroy {
  readonly initial = input<Doctor | null>(null);
  readonly saving = input(false);
  readonly submitLabel = input('Save');
  /** Field errors from the API's 400 response: { fieldName: [messages] } */
  readonly serverErrors = input<Record<string, string[]>>({});

  readonly submitted = output<DoctorInput>();
  readonly cancelled = output<void>();

  private readonly fb = inject(FormBuilder);
  protected readonly roles = ROLE_OPTIONS.filter(role => role.value !== 'Patient');
  protected readonly canUploadPhoto = isMock('doctors');

  protected readonly form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(200)]],
    specialty: ['', [Validators.required, Validators.maxLength(200)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(256)]],
    yearsOfExperience: [0, [Validators.required, Validators.min(0), Validators.max(70), Validators.pattern(/^\d+$/)]],
    role: [DEFAULT_DOCTOR_ROLE as string, [Validators.required, (c) => (isRole(c.value) || !c.value ? null : { invalidRole: true })]],
    bio: ['', [Validators.required, Validators.maxLength(2000)]],
  });

  private readonly selectedRole = toSignal(this.form.controls.role.valueChanges, {
    initialValue: this.form.controls.role.value,
  });
  protected readonly roleHint = computed(() => this.roles.find((r) => r.value === this.selectedRole())?.hint ?? '');

  // photo state (same behaviour as the patient form)
  private readonly photoFile = signal<File | null>(null);
  private readonly preview = signal<string | null>(null);
  private readonly removePhoto = signal(false);
  protected readonly photoError = signal<string | null>(null);
  protected readonly photoShown = computed(
    () => this.preview() ?? (this.removePhoto() ? null : (this.initial()?.photoUrl ?? null)),
  );
  protected readonly photoMessage = computed(() => this.photoError() ?? this.serverErrors()['photo']?.[0] ?? null);

  ngOnInit() {
    const d = this.initial();
    if (d) {
      this.form.patchValue({
        fullName: d.fullName,
        specialty: d.specialty,
        email: d.email ?? '',
        yearsOfExperience: d.yearsOfExperience,
        role: d.role ?? DEFAULT_DOCTOR_ROLE,
        bio: d.bio,
      });
    }
  }

  ngOnDestroy() {
    this.revokePreview();
  }

  protected fieldError(name: Field): string | null {
    const c = this.form.controls[name];
    return (c.touched ? firstMessage(c, MESSAGES[name]) : null) ?? this.serverErrors()[name]?.[0] ?? null;
  }

  protected onFile(ev: Event) {
    const el = ev.target as HTMLInputElement;
    const file = el.files?.[0];
    el.value = '';
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) return this.photoError.set('Only JPG, PNG or WEBP images are allowed.');
    if (file.size > MAX_BYTES) return this.photoError.set('Image must be 2 MB or smaller.');
    this.photoError.set(null);
    this.revokePreview();
    this.photoFile.set(file);
    this.preview.set(URL.createObjectURL(file));
    this.removePhoto.set(false);
  }

  protected clearPhoto() {
    this.photoError.set(null);
    if (this.photoFile()) {
      this.revokePreview();
      this.photoFile.set(null);
      this.preview.set(null);
    } else {
      this.removePhoto.set(true);
    }
  }

  protected submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.submitted.emit({
      fullName: v.fullName.trim(),
      specialty: v.specialty.trim(),
      bio: v.bio.trim(),
      yearsOfExperience: Number(v.yearsOfExperience),
      email: v.email.trim(),
      role: v.role as Role,
      photo: this.photoFile(),
      removePhoto: this.removePhoto(),
    });
  }

  private revokePreview() {
    const url = this.preview();
    if (url) URL.revokeObjectURL(url);
  }
}
