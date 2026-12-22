import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AppointmentsService } from '../../core/appointments/appointments.service';
import { DEFAULT_DURATION, DURATIONS } from '../../core/appointments/appointment.rules';
import { AuthService } from '../../core/auth/auth.service';
import { isBookableDoctor } from '../../core/doctors/doctor-kind';
import { PatientAccess } from '../../core/patients/patient-access.service';
import { DoctorsService } from '../../core/doctors/doctors.service';
import { conflictAwareMessage, errorMessage, fieldErrors } from '../../core/http-errors';
import { Doctor, Patient } from '../../core/models';
import { NoticeService } from '../../core/notice.service';
import { addDays, cairoToday, formatCairo } from '../../core/time';
import { PatientPicker } from '../../shared/patient-picker/patient-picker';
import { SlotPicker } from '../../shared/slot-picker/slot-picker';

@Component({
  selector: 'app-appointment-book',
  imports: [ReactiveFormsModule, RouterLink, PatientPicker, SlotPicker],
  templateUrl: './appointment-book.html',
})
export class AppointmentBook {
  private readonly api = inject(AppointmentsService);
  private readonly doctorsApi = inject(DoctorsService);
  private readonly fb = inject(FormBuilder);
  private readonly access = inject(PatientAccess);
  private readonly router = inject(Router);
  private readonly notice = inject(NoticeService);
  protected readonly auth = inject(AuthService);

  protected readonly durations = DURATIONS;
  protected readonly minDate = addDays(cairoToday(), 0);
  /** Patients book for themselves; Administrator and Staff choose the patient (ReferringPhysician cannot book). */
  protected readonly ownPatientId = computed(() => (this.auth.role() === 'Patient' ? this.auth.user()?.patientId ?? null : null));
  protected readonly needsLink = computed(() => this.auth.role() === 'Patient' && !this.ownPatientId());

  /** Appointments are booked with referring physicians only; radiologists are assigned to exams (see exam-request). */
  protected readonly doctors = signal<Doctor[]>([]);
  protected readonly patient = signal<Patient | null>(null);
  protected readonly slot = signal<string | null>(null);
  protected readonly slotsRevision = signal(0);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly serverErrors = signal<Record<string, string[]>>({});
  protected readonly submitted = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    doctorId: ['', Validators.required],
    date: [cairoToday(), Validators.required],
    duration: [DEFAULT_DURATION],
    reason: ['', [Validators.required, Validators.maxLength(300)]],
    notes: ['', Validators.maxLength(1000)],
  });
  protected readonly values = signal(this.form.getRawValue());

  protected readonly chosenLabel = computed(() => { const s = this.slot(); return s ? `${formatCairo(s, 'long')} (Cairo time)` : null; });

  constructor() {
    this.doctorsApi.list().subscribe({ next: (d) => this.doctors.set(d.filter(isBookableDoctor)), error: (e) => this.error.set(errorMessage(e, 'Could not load doctors.')) });
    this.form.valueChanges.subscribe(() => this.values.set(this.form.getRawValue()));
  }

  protected pickSlot(startUtc: string) { this.slot.set(startUtc); }

  /** Changing doctor, day or length invalidates the chosen time. */
  protected resetSlot() { this.slot.set(null); }

  protected submit() {
    this.submitted.set(true);
    const patientId = this.ownPatientId() ?? this.patient()?.id;
    if (this.form.invalid || !patientId || !this.slot()) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    this.serverErrors.set({});
    this.api.create({
      patientId, doctorId: v.doctorId, startUtc: this.slot()!, durationMinutes: Number(v.duration),
      reason: v.reason.trim(), notes: v.notes.trim() || null,
    }).subscribe({
      next: (a) => { this.access.refresh(); this.notice.show('Appointment booked.', 'success'); this.router.navigate(['/appointments', a.id]); },
      error: (e) => {
        this.saving.set(false);
        this.serverErrors.set(fieldErrors(e));
        // 409 = the slot was taken meanwhile: ask for another time and refresh the grid
        if (e?.status === 409) { this.slot.set(null); this.slotsRevision.update(v => v + 1); }
        this.error.set(conflictAwareMessage(e, 'Could not book the appointment.', 'That time is no longer available. Choose another time.'));
      },
    });
  }
}
