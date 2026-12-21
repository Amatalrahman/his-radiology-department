import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppointmentsService } from '../../core/appointments/appointments.service';
import { visitSummaries } from '../../core/appointments/visit-summary';
import { Exam } from '../../core/exams/exam.models';
import { imagingHistory } from '../../core/exams/exam-history';
import { MODALITY_LABEL } from '../../core/exams/exam.rules';
import { ExamsService } from '../../core/exams/exams.service';
import { errorMessage } from '../../core/http-errors';
import { CairoDatePipe } from '../../shared/cairo-date.pipe';
import { StatusBadge } from '../../shared/status-badge/status-badge';

/** Medical history, imaging part: finalized report summaries only. Never a draft, for any viewer. */
@Component({
  selector: 'app-patient-imaging-history',
  imports: [RouterLink, CairoDatePipe],
  template: `
    <section class="card">
      <h2>Imaging history</h2>
      @if (error()) { <div class="error-banner" role="alert">{{ error() }}</div> }
      @else if (exams() === null) { <p class="muted">Loading…</p> }
      @else {
        @if (history().items.length === 0) { <p class="muted">No finalized imaging reports yet.</p> }
        @else {
          <ol class="timeline">
            @for (i of history().items; track i.id) {
              <li>
                <div class="when">{{ i.finalizedAtUtc | cairoDate: 'date' }} · {{ modality[i.modality] }} · {{ i.bodyPart }}</div>
                <strong>{{ i.outcome }}</strong>
                @if (i.impression) { <p class="details">{{ i.impression }}</p> }
                <div class="actions-row"><a [routerLink]="['/exams', i.id]" class="link-btn">Open report</a></div>
              </li>
            }
          </ol>
        }
        @if (history().pending > 0) {
          <p class="muted small">{{ history().pending }} more exam{{ history().pending === 1 ? '' : 's' }} not finalized yet. Their reports appear here once finalized.</p>
        }
      }
    </section>
  `,
})
export class PatientImagingHistory {
  private readonly api = inject(ExamsService);
  readonly patientId = input.required<string>();
  protected readonly modality = MODALITY_LABEL;
  protected readonly exams = signal<Exam[] | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly history = computed(() => imagingHistory(this.exams() ?? []));

  constructor() {
    effect((onCleanup) => {
      this.exams.set(null);
      this.error.set(null);
      const sub = this.api.list({ page: 1, pageSize: 100, patientId: this.patientId() }).subscribe({
        next: (r) => this.exams.set(r.items),
        error: (e) => this.error.set(errorMessage(e, 'Could not load imaging history.')),
      });
      onCleanup(() => sub.unsubscribe());
    });
  }
}

/** Compact Visits / activity: date, status and a neutral label. No reasons, no diagnoses. */
@Component({
  selector: 'app-patient-visits',
  imports: [RouterLink, CairoDatePipe, StatusBadge],
  template: `
    <section class="card">
      <div class="card-head"><h2>Visits and activity</h2><a routerLink="/appointments" class="link-btn">All appointments</a></div>
      @if (error()) { <div class="error-banner" role="alert">{{ error() }}</div> }
      @else if (summary() === null) { <p class="muted">Loading…</p> }
      @else if (summary()!.items.length === 0) { <p class="muted">No visits yet.</p> }
      @else {
        <ul class="visit-list">
          @for (v of summary()!.items; track v.id) {
            <li>
              <a [routerLink]="['/appointments', v.id]">{{ v.startUtc | cairoDate: 'date' }}</a>
              <span>{{ v.label }}</span>
              <app-status-badge [value]="v.status" />
            </li>
          }
        </ul>
        @if (summary()!.more > 0) { <p class="muted small">and {{ summary()!.more }} earlier.</p> }
      }
    </section>
  `,
  styles: `.visit-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
    .visit-list li { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
    .visit-list li > a { min-width: 7.5em; }`,
})
export class PatientVisits {
  private readonly api = inject(AppointmentsService);
  readonly patientId = input.required<string>();
  protected readonly summary = signal<ReturnType<typeof visitSummaries> | null>(null);
  protected readonly error = signal<string | null>(null);

  constructor() {
    effect((onCleanup) => {
      this.summary.set(null);
      this.error.set(null);
      const sub = this.api.list({ page: 1, pageSize: 100, patientId: this.patientId() }).subscribe({
        next: (r) => this.summary.set(visitSummaries(r.items, 10)),
        error: (e) => this.error.set(errorMessage(e, 'Could not load visits.')),
      });
      onCleanup(() => sub.unsubscribe());
    });
  }
}
