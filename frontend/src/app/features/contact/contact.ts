import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { InquiriesService } from '../../core/inquiries/inquiries.service';
import { firstMessage, phoneValidator } from '../../shared/validators';
import { isMock } from '../../core/modes';
import { errorMessage } from '../../core/http-errors';

type Field = 'fullName' | 'email' | 'phone' | 'subject' | 'message';

const MESSAGES: Record<Field, Record<string, string>> = {
  fullName: { required: 'Your name is required.', maxlength: 'Name must be 200 characters or fewer.' },
  email: {
    required: 'Email is required.',
    email: 'Enter a valid email address.',
    maxlength: 'Email must be 256 characters or fewer.',
  },
  phone: { phone: 'Enter a valid phone number (7–15 digits).' },
  subject: { required: 'Subject is required.', maxlength: 'Subject must be 200 characters or fewer.' },
  message: {
    required: 'Message is required.',
    minlength: 'Message must be at least 10 characters.',
    maxlength: 'Message must be 2000 characters or fewer.',
  },
};

@Component({
  selector: 'app-contact',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './contact.html',
})
export class Contact {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(InquiriesService);
  private readonly doctor = inject(ActivatedRoute).snapshot.queryParamMap.get('doctor');

  protected readonly sending = signal(false);
  protected readonly collectsPhone = isMock('inquiries');
  protected readonly sent = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly serverErrors = signal<Record<string, string[]>>({});

  protected readonly form = this.fb.nonNullable.group({
    fullName: ['', [Validators.required, Validators.maxLength(200)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(256)]],
    phone: ['', [phoneValidator]],
    subject: [this.doctor ? `Question for ${this.doctor}`.slice(0, 200) : '', [Validators.required, Validators.maxLength(200)]],
    message: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(2000)]],
  });

  protected fieldError(name: Field): string | null {
    const c = this.form.controls[name];
    return (c.touched ? firstMessage(c, MESSAGES[name]) : null) ?? this.serverErrors()[name]?.[0] ?? null;
  }

  protected submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.sending.set(true);
    this.error.set(null);
    this.serverErrors.set({});

    this.api
      .submit({
        fullName: v.fullName.trim(),
        email: v.email.trim(),
        phone: v.phone.trim() || null,
        subject: v.subject.trim(),
        message: v.message.trim(),
      })
      .subscribe({
        next: () => {
          this.sending.set(false);
          this.sent.set(true);
        },
        error: (err) => {
          this.sending.set(false);
          if (err?.status === 400 && err.error?.errors) this.serverErrors.set(err.error.errors);
          else this.error.set(errorMessage(err, 'Something went wrong. Try again.'));
        },
      });
  }

  protected another() {
    this.form.reset({ subject: '' });
    this.sent.set(false);
  }
}
