import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { AppointmentsService } from '../../core/appointments/appointments.service';
import { Slot } from '../../core/appointments/appointment.models';
import { errorMessage } from '../../core/http-errors';
import { addDays, cairoLocalToUtc, formatCairo } from '../../core/time';

/**
 * Free/busy slots for one doctor on one Cairo calendar day (GET /doctors/{id}/availability).
 * Emits the chosen start as a UTC ISO string; the parent never handles time zones.
 */
@Component({
  selector: 'app-slot-picker',
  template: `
    @if (!doctorId() || !date()) {
      <p class="muted">Choose a doctor and a date to see available times.</p>
    } @else if (loading()) {
      <p class="muted">Loading times…</p>
    } @else if (error()) {
      <div class="error-banner" role="alert">{{ error() }}</div>
    } @else if (slots().length === 0) {
      <p class="muted">The doctor does not work on this day. Try another date.</p>
    } @else {
      <div class="slots" role="listbox" aria-label="Available times (Cairo time)">
        @for (s of slots(); track s.startUtc) {
          <button type="button" role="option" class="slot" [class.selected]="s.startUtc === selected()"
                  [attr.aria-selected]="s.startUtc === selected()" [disabled]="!s.available" (click)="picked.emit(s.startUtc)">
            {{ label(s) }}
          </button>
        }
      </div>
      @if (!anyFree()) { <p class="muted">Everything is booked on this day. Try another date.</p> }
    }
  `,
  styles: [`
    .slots { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 8px; }
    .slot { padding: 8px 6px; font: inherit; border: 1px solid var(--line); border-radius: var(--r-md); background: var(--glass-strong); color: var(--navy); font-variant-numeric: tabular-nums; cursor: pointer; }
    .slot:hover:not(:disabled) { border-color: var(--cyan); box-shadow: 0 2px 8px rgba(43, 170, 236, 0.2); }
    .slot.selected { background: var(--navy); color: #fff; border-color: var(--navy); box-shadow: inset 0 -3px 0 var(--teal); }
    .slot:disabled { background: rgba(22, 60, 112, 0.05); color: #9aa7b4; text-decoration: line-through; cursor: not-allowed; }
  `],
})
export class SlotPicker {
  private readonly api = inject(AppointmentsService);

  readonly doctorId = input<string | null>(null);
  /** Cairo calendar day, yyyy-MM-dd. */
  readonly date = input<string | null>(null);
  readonly durationMinutes = input(30);
  readonly selected = input<string | null>(null);
  readonly ignoreAppointmentId = input<string | undefined>(undefined);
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
      if (!doctorId || !date) { this.slots.set([]); return; }
      this.loading.set(true);
      this.error.set(null);
      const sub = this.api.slots({
        doctorId, durationMinutes, ignoreAppointmentId,
        fromUtc: cairoLocalToUtc(date, '00:00'), toUtc: cairoLocalToUtc(addDays(date, 1), '00:00'),
      }).subscribe({
        next: (r) => { this.slots.set(r); this.loading.set(false); },
        error: (e) => { this.error.set(errorMessage(e, 'Could not load the available times.')); this.loading.set(false); },
      });
      onCleanup(() => sub.unsubscribe());
    });
  }
}
