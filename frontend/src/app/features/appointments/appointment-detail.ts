import { Component, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, catchError, exhaustMap, timer } from 'rxjs';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AppointmentsService } from '../../core/appointments/appointments.service';
import { Appointment, AppointmentStatus } from '../../core/appointments/appointment.models';
import {
  DEFAULT_DURATION, DURATIONS, MIN_NOTE, STATUS_ACTION_LABEL, canReopen, canMoveAppointment, availableStatusMoves,
} from '../../core/appointments/appointment.rules';
import { AuthService } from '../../core/auth/auth.service';
import { conflictAwareMessage, errorMessage, fieldErrors, isNotFound } from '../../core/http-errors';
import { humanize } from '../../core/format';
import { NoticeService } from '../../core/notice.service';
import { addDays, cairoDateKey, cairoToday } from '../../core/time';
import { CairoDatePipe } from '../../shared/cairo-date.pipe';
import { Modal } from '../../shared/modal/modal';
import { SlotPicker } from '../../shared/slot-picker/slot-picker';
import { StatusBadge } from '../../shared/status-badge/status-badge';

@Component({
  selector: 'app-appointment-detail',
  imports: [ReactiveFormsModule, RouterLink, CairoDatePipe, Modal, SlotPicker, StatusBadge],
  templateUrl: './appointment-detail.html',
})
export class AppointmentDetail {
  private readonly api = inject(AppointmentsService);
  private readonly notice = inject(NoticeService);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  protected readonly auth = inject(AuthService);

  protected readonly durations = DURATIONS;
  protected readonly minDate = cairoToday();
  protected readonly actionLabel = STATUS_ACTION_LABEL;

  protected readonly appt = signal<Appointment | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly pollError = signal<string | null>(null);
  protected readonly now = signal(Date.now());
  protected readonly slotsRevision = signal(0);

  protected readonly humanize = humanize;
  protected readonly dialog = signal<'reschedule' | 'cancel' | 'noshow' | 'reopen' | null>(null);
  protected readonly dialogError = signal<string | null>(null);

  // reschedule dialog state
  protected readonly newDate = new FormControl(cairoToday(), { nonNullable: true });
  protected readonly newDuration = new FormControl(30, { nonNullable: true });
  protected readonly newDateValue = signal(cairoToday());
  protected readonly newDurationValue = signal(30);
  protected readonly newSlot = signal<string | null>(null);
  // cancel dialog state
  protected readonly reason = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(300)] });
  // no-show / reopen dialog state (the note goes on the status history)
  protected readonly note = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(300)] });
  protected readonly noteError = signal<string | null>(null);

  protected readonly canManage = computed(() => {
    const a = this.appt();
    if (!a) return false;
    const u = this.auth.user();
    if (this.auth.can('appointments.manage')) return true;
    if (!this.auth.can('appointments.manageOwn') || !u) return false;
    return u.role === 'Patient' && u.patientId === a.patientId;
  });
  protected readonly reschedulable = computed(() => !!this.appt() && this.canManage() && canMoveAppointment(this.appt()!, this.now()));
  protected readonly cancellable = this.reschedulable;
  protected readonly moves = computed(() => (this.appt() && this.auth.can('appointments.status') ? availableStatusMoves(this.appt()!, this.now()) : []));
  /** Administrator/Staff can undo an accidental No-show; everyone else just reads the status and its history. */
  protected readonly reopenable = computed(() => !!this.appt() && canReopen(this.appt()!.status) && this.auth.can('appointments.reopen'));
  protected readonly history = computed(() => (this.appt()?.statusHistory ?? []).slice().reverse());
  protected readonly canSync = computed(() => this.auth.can('appointments.sync'));
  protected readonly canRequestExam = computed(() => this.auth.can('exams.request') && ['CheckedIn', 'Completed'].includes(this.appt()?.status ?? ''));

  constructor() {
    timer(0, 1000).pipe(takeUntilDestroyed()).subscribe(() => this.now.set(Date.now()));
    this.newDate.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => { this.newDateValue.set(v); this.newSlot.set(null); });
    this.newDuration.valueChanges.pipe(takeUntilDestroyed()).subscribe((v) => { this.newDurationValue.set(+v); this.newSlot.set(null); });
    this.api.get(this.id).pipe(takeUntilDestroyed()).subscribe({
      next: (a) => { this.appt.set(a); this.loading.set(false); },
      error: (e) => {
        this.loading.set(false);
        if (isNotFound(e)) this.notFound.set(true);
        else this.error.set(errorMessage(e, 'Could not load the appointment.'));
      },
    });
    effect(onCleanup => {
      if (this.appt()?.calendarSync.status !== 'Pending' || this.busy()) return;
      const polling = timer(3000, 3000).pipe(exhaustMap(() => this.api.get(this.id).pipe(
        catchError(e => { this.pollError.set(errorMessage(e, 'Could not refresh calendar status. Retrying shortly.')); return EMPTY; }),
      ))).subscribe(a => { this.pollError.set(null); this.appt.set(a); });
      onCleanup(() => polling.unsubscribe());
    });
  }

  protected setStatus(s: AppointmentStatus) {
    // No-show is easy to hit by accident and hard to see afterwards, so it asks first and records a note.
    if (s === 'NoShow') { this.openStatusDialog('noshow'); return; }
    this.act(this.api.setStatus(this.id, s), 'Status updated.');
  }

  protected openStatusDialog(kind: 'noshow' | 'reopen') {
    this.note.reset('');
    this.noteError.set(null);
    this.dialogError.set(null);
    this.dialog.set(kind);
  }

  protected confirmStatus() {
    const kind = this.dialog();
    if (kind !== 'noshow' && kind !== 'reopen') return;
    const text = this.note.value.trim();
    if (kind === 'reopen' && text.length < MIN_NOTE) { this.noteError.set('Explain why the no-show is being reopened.'); return; }
    this.busy.set(true);
    this.api.setStatus(this.id, kind === 'noshow' ? 'NoShow' : 'Scheduled', text || null).subscribe({
      next: (a) => {
        this.busy.set(false); this.appt.set(a); this.dialog.set(null);
        this.notice.show(kind === 'noshow' ? 'Marked as no-show.' : 'Reopened as scheduled. The correction is recorded in the history.', 'success');
      },
      error: (e) => {
        this.busy.set(false);
        this.noteError.set(fieldErrors(e)['note']?.[0] ?? null);
        this.dialogError.set(conflictAwareMessage(e, 'The change failed.', kind === 'reopen'
          ? 'That time slot has been taken since. Book a new appointment for the patient instead.'
          : 'This change is not allowed for the appointment in its current state.'));
      },
    });
  }

  protected retrySync() { this.act(this.api.retrySync(this.id), 'Calendar sync requested.'); }

  protected openReschedule() {
    const a = this.appt()!;
    this.newDate.setValue(cairoDateKey(a.startUtc) >= cairoToday() ? cairoDateKey(a.startUtc) : addDays(cairoToday(), 1));
    this.newDuration.setValue(DEFAULT_DURATION);
    this.newSlot.set(null);
    this.dialogError.set(null);
    this.dialog.set('reschedule');
  }

  protected openCancel() { this.reason.reset(''); this.dialogError.set(null); this.dialog.set('cancel'); }

  protected confirmReschedule() {
    const s = this.newSlot();
    if (!s) { this.dialogError.set('Choose a new time.'); return; }
    this.busy.set(true);
    this.api.reschedule(this.id, { startUtc: s, durationMinutes: +this.newDuration.value }).subscribe({
      next: (a) => { this.busy.set(false); this.appt.set(a); this.dialog.set(null); this.notice.show('Appointment rescheduled.', 'success'); },
      error: (e) => {
        this.busy.set(false);
        if (e?.status === 409) { this.newSlot.set(null); this.slotsRevision.update(v => v + 1); }
        this.dialogError.set(conflictAwareMessage(e, 'Could not reschedule.', 'That time is no longer available. Choose another time.'));
      },
    });
  }

  protected confirmCancel() {
    if (this.reason.invalid) { this.reason.markAsTouched(); return; }
    this.busy.set(true);
    this.api.cancel(this.id, this.reason.value.trim()).subscribe({
      next: (a) => { this.busy.set(false); this.appt.set(a); this.dialog.set(null); this.notice.show('Appointment cancelled.', 'success'); },
      error: (e) => { this.busy.set(false); this.dialogError.set(conflictAwareMessage(e, 'Could not cancel the appointment.', 'This appointment can no longer be cancelled.')); },
    });
  }

  private act(req: ReturnType<AppointmentsService['get']>, ok: string) {
    this.busy.set(true);
    req.subscribe({
      next: (a) => { this.busy.set(false); this.appt.set(a); this.notice.show(ok, 'success'); },
      error: (e) => { this.busy.set(false); this.notice.error(conflictAwareMessage(e, 'The action failed.', 'This change is not allowed for the appointment in its current state.')); },
    });
  }
}
