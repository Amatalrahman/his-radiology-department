import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AppointmentsService } from '../../core/appointments/appointments.service';
import { Appointment } from '../../core/appointments/appointment.models';
import { DoctorsService } from '../../core/doctors/doctors.service';
import { ExamPrice, MODALITIES, Modality, PRIORITIES, Priority } from '../../core/exams/exam.models';
import { MODALITY_LABEL } from '../../core/exams/exam.rules';
import { assignableRadiologists } from '../../core/doctors/doctor-kind';
import { PatientAccess } from '../../core/patients/patient-access.service';
import { ExamsService } from '../../core/exams/exams.service';
import { conflictAwareMessage, fieldErrors } from '../../core/http-errors';
import { Doctor, Patient } from '../../core/models';
import { NoticeService } from '../../core/notice.service';
import { PatientsService } from '../../core/patients/patients.service';
import { PatientPicker } from '../../shared/patient-picker/patient-picker';
import { CairoDatePipe } from '../../shared/cairo-date.pipe';

/** New exam request. Opened from an appointment (?appointmentId=…&patientId=…) it pre-fills the patient and links the visit. */
@Component({
  selector: 'app-exam-request',
  imports: [ReactiveFormsModule, RouterLink, PatientPicker, CairoDatePipe, DecimalPipe],
  templateUrl: './exam-request.html',
})
export class ExamRequest {
  private readonly api = inject(ExamsService);
  private readonly appts = inject(AppointmentsService);
  private readonly patientsApi = inject(PatientsService);
  private readonly doctorsApi = inject(DoctorsService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly notice = inject(NoticeService);
  private readonly access = inject(PatientAccess);
  private readonly q = inject(ActivatedRoute).snapshot.queryParamMap;

  protected readonly modalities = MODALITIES;
  protected readonly priorities = PRIORITIES;
  protected readonly modalityLabel = MODALITY_LABEL;

  protected readonly source = signal<Appointment | null>(null);
  protected readonly patient = signal<{ id: string; fullName: string; phone?: string } | null>(null);
  protected readonly lockedPatient = computed(() => !!this.source());
  /** Only imaging specialists are assignable to an exam; referring physicians are not offered here. */
  protected readonly doctors = signal<Doctor[]>([]);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly serverErrors = signal<Record<string, string[]>>({});
  protected readonly submitted = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    modality: ['MRI' as Modality, Validators.required],
    bodyPart: ['', [Validators.required, Validators.maxLength(100)]],
    clinicalIndication: ['', [Validators.required, Validators.maxLength(1000)]],
    priority: ['Routine' as Priority, Validators.required],
    assignedRadiologistId: [''],
  });

  /** null while loading; an empty list when the prices could not be loaded, which never blocks the request. */
  private readonly prices = signal<ExamPrice[] | null>(null);
  private readonly modality = toSignal(this.form.controls.modality.valueChanges, { initialValue: this.form.controls.modality.value });
  protected readonly pricesLoading = computed(() => this.prices() === null);
  protected readonly estimate = computed(() => this.prices()?.find((p) => p.modality === this.modality()) ?? null);

  constructor() {
    this.api.prices().subscribe({ next: (p) => this.prices.set(p), error: () => this.prices.set([]) });
    this.doctorsApi.list().subscribe({ next: (d) => this.doctors.set(assignableRadiologists(d)), error: () => undefined });
    const appointmentId = this.q.get('appointmentId');
    const patientId = this.q.get('patientId');
    if (appointmentId) {
      this.appts.get(appointmentId).subscribe({
        next: (a) => { this.source.set(a); this.patient.set({ id: a.patientId, fullName: a.patientName }); this.form.patchValue({ clinicalIndication: a.reason }); },
        error: () => this.error.set('The appointment could not be loaded, so the exam is not linked to it.'),
      });
    } else if (patientId) {
      this.patientsApi.get(patientId).subscribe({ next: (p) => this.patient.set({ id: p.id, fullName: p.fullName, phone: p.phone }), error: () => undefined });
    }
  }

  protected pick(p: Patient | null) { this.patient.set(p); }

  protected submit() {
    this.submitted.set(true);
    const patient = this.patient();
    if (this.form.invalid || !patient) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    this.serverErrors.set({});
    this.api.create({
      patientId: patient.id, modality: v.modality, bodyPart: v.bodyPart.trim(), clinicalIndication: v.clinicalIndication.trim(),
      priority: v.priority, sourceAppointmentId: this.source()?.id ?? null, assignedRadiologistId: v.assignedRadiologistId || null, scheduledAtUtc: null,
    }).subscribe({
      next: (e) => { this.access.refresh(); this.notice.show('Exam requested.', 'success'); this.router.navigate(['/exams', e.id]); },
      error: (e) => {
        this.saving.set(false);
        this.serverErrors.set(fieldErrors(e));
        this.error.set(conflictAwareMessage(e, 'Could not request the exam.', 'This exam conflicts with the linked appointment.'));
      },
    });
  }
}
