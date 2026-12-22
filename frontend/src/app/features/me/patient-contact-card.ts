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
 * only Phone and Address can be edited, and only on the patient's own record.
 */
@Component({
  selector: 'app-patient-contact-card',
  imports: [ReactiveFormsModule, CairoDatePipe],
  templateUrl: './patient-contact-card.html',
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
    address: ['', [Validators.maxLength(500)]],
  });

  protected start() {
    const p = this.record();
    this.form.reset({ phone: p.phone, address: p.address ?? '' });
    this.error.set(null);
    this.serverErrors.set({});
    this.editing.set(true);
  }

  protected msg(name: 'phone' | 'address'): string | null {
    const c = this.form.controls[name];
    const server = this.serverErrors()[name === 'phone' ? 'phoneNumber' : name]?.[0];
    if (server) return server;
    if (!c.touched || !c.errors) return null;
    if (c.errors['required']) return 'Phone is required.';
    if (c.errors['phone']) return 'Enter a valid phone number (7–15 digits).';
    if (c.errors['maxlength']) return `${name[0].toUpperCase()}${name.slice(1)} is too long.`;
    return null;
  }

  protected save() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    this.serverErrors.set({});
    this.api.updateOwnContact(this.record().id, { phone: v.phone, address: v.address || null }).subscribe({
      next: (p) => { this.saving.set(false); this.editing.set(false); this.saved.emit(p); this.notice.show('Contact details saved.', 'success'); },
      error: (e) => { this.saving.set(false); this.serverErrors.set(fieldErrors(e)); this.error.set(errorMessage(e, 'Could not save your contact details.')); },
    });
  }
}
