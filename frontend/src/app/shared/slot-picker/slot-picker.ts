import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { AppointmentsService } from '../../core/appointments/appointments.service';
import { Slot } from '../../core/appointments/appointment.models';
import { errorMessage } from '../../core/http-errors';
import { addDays, cairoDayStartUtc, formatCairo } from '../../core/time';

/**
 * Free/busy slots for one doctor on one Cairo calendar day (GET /doctors/{id}/availability).
 * Emits the chosen start as a UTC ISO string; the parent never handles time zones.
 */
@Component({
  selector: 'app-slot-picker',
  templateUrl: './slot-picker.html',
  styleUrl: './slot-picker.css',
})
export class SlotPicker {
  private readonly api = inject(AppointmentsService);

  readonly doctorId = input<string | null>(null);
  /** Cairo calendar day, yyyy-MM-dd. */
  readonly date = input<string | null>(null);
  readonly durationMinutes = input(30);
  readonly selected = input<string | null>(null);
  readonly ignoreAppointmentId = input<string | undefined>(undefined);
  readonly reloadKey = input(0);
  readonly picked = output<string>();

  protected readonly slots = signal<Slot[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly anyFree = computed(() => this.slots().some((s) => s.available));
  protected readonly label = (s: Slot) => formatCairo(s.startUtc, 'time');

  constructor() {
    effect((onCleanup) => {
      const doctorId = this.doctorId();
      const date = this.date();
      const durationMinutes = this.durationMinutes();
      const ignoreAppointmentId = this.ignoreAppointmentId();
      this.reloadKey();
      if (!doctorId || !date) { this.slots.set([]); return; }
      this.loading.set(true);
      this.error.set(null);
      this.slots.set([]);
      const sub = this.api.slots({
        doctorId, durationMinutes, ignoreAppointmentId,
        fromUtc: cairoDayStartUtc(date), toUtc: cairoDayStartUtc(addDays(date, 1)),
      }).subscribe({
        next: (r) => { this.slots.set(r); this.loading.set(false); },
        error: (e) => { this.error.set(errorMessage(e, 'Could not load the available times.')); this.loading.set(false); },
      });
      onCleanup(() => sub.unsubscribe());
    });
  }
}
