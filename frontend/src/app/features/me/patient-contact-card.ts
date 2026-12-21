import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { errorMessage, fieldErrors } from '../../core/http-errors';
import { Patient } from '../../core/models';
import { NoticeService } from '../../core/notice.service';
import { PatientsService } from '../../core/patients/patients.service';
import { CairoDatePipe } from '../../shared/cairo-date.pipe';
import { phoneValidator } from '../../shared/validators';

/**
 * A Patient's own record. Name, date of birth and gender are read-only here (the clinic maintains them);
 * only Phone, Email and Address can be edited, and only on the patient's own record.
 */
@Component({
  selector: 'app-patient-contact-card',
  imports: [ReactiveFormsModule, CairoDatePipe],
  template: `
    <section class="card">
      <div class="card-head">
        <h2>Patient record</h2>
        @if (canEdit() && !editing()) { <button type="button" class="btn btn-light btn-small" (click)="start()">Edit contact details</button> }
      </div>
      <dl class="dl">
        <dt>Name</dt><dd>{{ record().fullName }}</dd>
        <dt>Date of birth</dt><dd>{{ record().dateOfBirth | cairoDate: 'date' }}</dd>
        <dt>Gender</dt><dd>{{ record().gender }}</dd>
        @if (!editing()) {
          <dt>Phone</dt><dd>{{ record().phone }}</dd>
          <dt>Email</dt><dd>{{ record().email || '—' }}</dd>
          <dt>Address</dt><dd>{{ record().address || '—' }}</dd>
        }
      </dl>
      @if (editing()) {
        <form [formGroup]="form" (ngSubmit)="save()" novalidate class="stack" aria-label="Edit contact details">
          @if (error()) { <div class="error-banner" role="alert">{{ error() }}</div> }
          <label class="field"><span>Phone *</span><input name="phone" type="tel" formControlName="phone" maxlength="20" autocomplete="tel" />
            @if (msg('phone'); as m) { <small class="error">{{ m }}</small> }</label>
          <label class="field"><span>Email</span><input name="email" type="email" formControlName="email" maxlength="256" autocomplete="email" />
            @if (msg('email'); as m) { <small class="error">{{ m }}</small> }</label>
          <label class="field"><span>Address</span><textarea name="address" formControlName="address" rows="2" maxlength="500"></textarea>
            @if (msg('address'); as m) { <small class="error">{{ m }}</small> }</label>
          <p class="muted small">To change your name, date of birth or gender, ask the clinic staff.</p>
          <div class="actions-row">
            <button type="submit" class="btn" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save' }}</button>
            <button type="button" class="btn btn-light" (click)="editing.set(false)" [disabled]="saving()">Cancel</button>
          </div>
        </form>
      }
    </section>
  `,
})
export class PatientContactCard {
  private readonly api = inject(PatientsService);
  private readonly fb = inject(FormBuilder);
  private readonly notice = inject(NoticeService);
  private readonly auth = inject(AuthService);

  readonly record = input.required<Patient>();
  readonly saved = output<Patient>();

  protected readonly canEdit = computed(() => this.auth.can('patients.editOwnContact') && this.auth.user()?.patientId === this.record().id);
  protected readonly editing = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly serverErrors = signal<Record<string, string[]>>({});

  protected readonly form = this.fb.nonNullable.group({
    phone: ['', [Validators.required, phoneValidator, Validators.maxLength(20)]],
    email: ['', [Validators.email, Validators.maxLength(256)]],
    address: ['', [Validators.maxLength(500)]],
  });

  protected start() {
    const p = this.record();
    this.form.reset({ phone: p.phone, email: p.email ?? '', address: p.address ?? '' });
    this.error.set(null);
    this.serverErrors.set({});
    this.editing.set(true);
  }

  protected msg(name: 'phone' | 'email' | 'address'): string | null {
    const c = this.form.controls[name];
    const server = this.serverErrors()[name === 'phone' ? 'phoneNumber' : name]?.[0];
    if (server) return server;
    if (!c.touched || !c.errors) return null;
    if (c.errors['required']) return 'Phone is required.';
    if (c.errors['phone']) return 'Enter a valid phone number (7–15 digits).';
    if (c.errors['email']) return 'Enter a valid email address.';
    if (c.errors['maxlength']) return `${name[0].toUpperCase()}${name.slice(1)} is too long.`;
    return null;
  }

  protected save() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    this.serverErrors.set({});
    this.api.updateOwnContact(this.record().id, { phone: v.phone, email: v.email || null, address: v.address || null }).subscribe({
      next: (p) => { this.saving.set(false); this.editing.set(false); this.saved.emit(p); this.notice.show('Contact details saved.', 'success'); },
      error: (e) => { this.saving.set(false); this.serverErrors.set(fieldErrors(e)); this.error.set(errorMessage(e, 'Could not save your contact details.')); },
    });
  }
}
