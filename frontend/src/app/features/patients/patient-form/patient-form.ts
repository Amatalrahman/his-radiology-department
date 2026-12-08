import { features } from '../../../core/features';
import { Component, OnDestroy, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { GENDERS, Gender, Patient, PatientInput } from '../../../core/models';
import { PatientAvatar } from '../../../shared/patient-avatar/patient-avatar';
import { dobValidator, phoneValidator, todayIso } from '../../../shared/validators';

type FieldName = 'fullName' | 'dateOfBirth' | 'gender' | 'phone' | 'email' | 'address';

const MESSAGES: Record<FieldName, Record<string, string>> = {
  fullName: {
    required: 'Full name is required.',
    minlength: 'Full name must be at least 2 characters.',
    maxlength: 'Full name must be 200 characters or fewer.',
  },
  gender: { required: 'Gender is required.' },
  dateOfBirth: {
    required: 'Date of birth is required.',
    future: 'Date of birth cannot be in the future.',
    tooOld: 'Date of birth must be 1900 or later.',
  },
  phone: {
    required: 'Phone is required.',
    maxlength: 'Phone must be 20 characters or fewer.',
    phone: 'Enter a valid phone number (7–15 digits).',
  },
  email: {
    email: 'Enter a valid email address.',
    maxlength: 'Email must be 256 characters or fewer.',
  },
  address: { maxlength: 'Address must be 500 characters or fewer.' },
};

const ALLOWED_TYPES = ['image/jpeg', 'image/png'];
const MAX_BYTES = 5 * 1024 * 1024;

@Component({
  selector: 'app-patient-form',
  imports: [ReactiveFormsModule, PatientAvatar],
  templateUrl: './patient-form.html',
  styleUrl: './patient-form.css',
})
export class PatientForm implements OnInit, OnDestroy {
  protected readonly features = features;
  readonly initial = input<Patient | null>(null);
  readonly saving = input(false);
  readonly submitLabel = input('Save');
  /** Field errors from the API's 400 response: { fieldName: [messages] } */
  readonly serverErrors = input<Record<string, string[]>>({});

  readonly submitted = output<PatientInput>();
  readonly cancelled = output<void>();

  private readonly fb = inject(FormBuilder);
  protected readonly today = todayIso();
  protected readonly genders = GENDERS;

  protected readonly form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(200)]],
    gender: ['', [Validators.required]],
    dateOfBirth: ['', [Validators.required, dobValidator]],
    phone: ['', [Validators.required, phoneValidator, Validators.maxLength(20)]],
    email: ['', [Validators.email, Validators.maxLength(256)]],
    address: ['', [Validators.maxLength(500)]],
  });

  // photo state
  private readonly photoFile = signal<File | null>(null);
  private readonly preview = signal<string | null>(null);
  private readonly removePhoto = signal(false);
  protected readonly photoError = signal<string | null>(null);
  protected readonly canClearPhoto = computed(() => !!this.photoFile() ||
    (features.photoRemoval && !!this.initial()?.photoUrl && !this.removePhoto()));

  protected readonly photoShown = computed(
    () => this.preview() ?? (this.removePhoto() ? null : (this.initial()?.photoUrl ?? null)),
  );
  protected readonly photoMessage = computed(
    () => this.photoError() ?? this.serverErrors()['photo']?.[0] ?? null,
  );

  ngOnInit() {
    const p = this.initial();
    if (p) {
      this.form.patchValue({
        fullName: p.fullName,
        dateOfBirth: p.dateOfBirth,
        gender: p.gender,
        phone: p.phone,
        email: p.email ?? '',
        address: p.address ?? '',
      });
    }
  }

  ngOnDestroy() {
    this.revokePreview();
  }

  protected error(name: FieldName): string | null {
    const c = this.form.controls[name];
    if (c.touched && c.errors) {
      return MESSAGES[name][Object.keys(c.errors)[0]] ?? 'Invalid value.';
    }
    return this.serverErrors()[name]?.[0] ?? null;
  }

  protected onFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // lets the user pick the same file again
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      this.photoError.set('Only JPEG and PNG images are allowed.');
      return;
    }
    if (file.size < 12 || file.size > MAX_BYTES) {
      this.photoError.set('Image must be between 12 bytes and 5 MiB.');
      return;
    }
    this.photoError.set(null);
    this.revokePreview();
    this.photoFile.set(file);
    this.preview.set(URL.createObjectURL(file));
    this.removePhoto.set(false);
  }

  protected clearPhoto() {
    this.photoError.set(null);
    if (this.photoFile()) {
      // undo a newly chosen file (the saved photo, if any, shows again)
      this.revokePreview();
      this.photoFile.set(null);
      this.preview.set(null);
    } else if (features.photoRemoval) {
      this.removePhoto.set(true); // mock-only: remove the saved photo on save
    }
  }

  protected submit() {
    if (this.form.invalid || this.photoError()) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.submitted.emit({
      fullName: v.fullName.trim(),
      dateOfBirth: v.dateOfBirth,
      gender: v.gender as Gender,
      phone: v.phone.trim(),
      email: v.email.trim() || null,
      address: v.address.trim() || null,
      photo: this.photoFile(),
      removePhoto: this.removePhoto(),
    });
  }

  private revokePreview() {
    const url = this.preview();
    if (url) URL.revokeObjectURL(url);
  }
}