import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { NoticeService } from '../../../core/notice.service';
import { GENDERS } from '../../../core/models';
import { dobValidator, firstMessage, passwordValidator, passwordsMatch, phoneValidator, todayIso } from '../../../shared/validators';

type Field = 'fullName' | 'email' | 'gender' | 'dateOfBirth' | 'phone' | 'password' | 'confirmPassword';

const MESSAGES: Record<Field, Record<string, string>> = {
  fullName: {
    required: 'Full name is required.',
    minlength: 'Full name must be at least 2 characters.',
    maxlength: 'Full name must be 200 characters or fewer.',
  },
  email: {
    required: 'Email is required.',
    email: 'Enter a valid email address.',
    maxlength: 'Email must be 256 characters or fewer.',
  },
  gender: { required: 'Gender is required.' },
  dateOfBirth: {
    required: 'Date of birth is required.',
    future: 'Date of birth cannot be in the future.',
    tooOld: 'Date of birth must be 1900 or later.',
  },
  phone: { required: 'Phone is required.', phone: 'Enter a valid phone number (7–15 digits).' },
  password: {
    required: 'Password is required.',
    minlength: 'Password must be at least 8 characters.',
    lower: 'Password needs a lowercase letter.',
    upper: 'Password needs an uppercase letter.',
    digit: 'Password needs a digit.',
    symbol: 'Password needs a symbol (for example @ or !).',
  },
  confirmPassword: { required: 'Confirm your password.' },
};

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './register.html',
})
export class Register {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notices = inject(NoticeService);

  protected readonly genders = GENDERS;
  protected readonly today = todayIso();
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly serverErrors = signal<Record<string, string[]>>({});

  protected readonly form = this.fb.nonNullable.group(
    {
      fullName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(200)]],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(256)]],
      gender: ['', Validators.required],
      dateOfBirth: ['', [Validators.required, dobValidator]],
      phone: ['', [Validators.required, phoneValidator]],
      password: ['', [Validators.required, passwordValidator]],
      confirmPassword: ['', Validators.required],
    },
    { validators: passwordsMatch },
  );

  protected fieldError(name: Field): string | null {
    const c = this.form.controls[name];
    if (c.touched) {
      const m = firstMessage(c, MESSAGES[name]);
      if (m) return m;
      if (name === 'confirmPassword' && this.form.errors?.['mismatch']) return 'Passwords do not match.';
    }
    return this.serverErrors()[name]?.[0] ?? null;
  }

  protected submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    this.serverErrors.set({});

    this.auth
      .register({
        fullName: v.fullName.trim(),
        email: v.email.trim(),
        password: v.password,
        dateOfBirth: v.dateOfBirth,
        gender: v.gender as 'Male' | 'Female',
        phone: v.phone.trim(),
      })
      .subscribe({
        next: (res) => {
          this.notices.show('Your account was created. Welcome!');
          this.router.navigateByUrl(res.user.role === 'Patient' ? '/me' : '/');
        },
        error: (err) => {
          this.saving.set(false);
          if (err?.status === 400 && err.error?.errors) this.serverErrors.set(err.error.errors);
          else this.error.set(err?.error?.title ?? 'Something went wrong. Try again.');
        },
      });
  }
}
