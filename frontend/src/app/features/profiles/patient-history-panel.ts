import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { cairoToday } from '../../core/time';
import { errorMessage, fieldErrors } from '../../core/http-errors';
import { NoticeService } from '../../core/notice.service';
import { HistoryEntry } from '../../core/profiles/profile.models';
import { ProfilesService } from '../../core/profiles/profiles.service';
import { CairoDatePipe } from '../../shared/cairo-date.pipe';
import { Modal } from '../../shared/modal/modal';

/** Dated medical history (visits, procedures, diagnoses, notes), newest first. */
@Component({
  selector: 'app-patient-history-panel',
  imports: [ReactiveFormsModule, CairoDatePipe, Modal],
  templateUrl: './patient-history-panel.html',
})
export class PatientHistoryPanel {
  private readonly api = inject(ProfilesService);
  private readonly fb = inject(FormBuilder);
  private readonly notice = inject(NoticeService);
  private readonly auth = inject(AuthService);

  readonly patientId = input.required<string>();
  protected readonly canManage = computed(() => this.auth.can('history.manage'));
  protected readonly today = cairoToday();

  protected readonly entries = signal<HistoryEntry[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly editing = signal<HistoryEntry | 'new' | null>(null);
  protected readonly saving = signal(false);
  protected readonly serverErrors = signal<Record<string, string[]>>({});
  protected readonly dialogError = signal<string | null>(null);
  protected readonly confirmDelete = signal<HistoryEntry | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    entryDate: [cairoToday(), Validators.required],
    title: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(200)]],
    notes: ['', Validators.maxLength(2000)],
  });

  constructor() {
    effect(() => { this.patientId(); this.load(); });
  }

  private load() {
    this.loading.set(true);
    this.error.set(null);
    this.api.listHistory(this.patientId()).subscribe({
      next: (r) => { this.entries.set(r); this.loading.set(false); },
      error: (e) => { this.error.set(errorMessage(e, 'Could not load the history.')); this.loading.set(false); },
    });
  }

  protected openNew() {
    this.form.reset({ entryDate: cairoToday(), title: '', notes: '' });
    this.dialogError.set(null);
    this.serverErrors.set({});
    this.editing.set('new');
  }

  protected openEdit(e: HistoryEntry) {
    this.form.reset({ entryDate: e.entryDate, title: e.title, notes: e.notes ?? '' });
    this.dialogError.set(null);
    this.serverErrors.set({});
    this.editing.set(e);
  }

  protected err(name: 'entryDate' | 'title'): string | null {
    const c = this.form.controls[name];
    return this.serverErrors()[name]?.[0] ?? (c.touched && c.errors ? (name === 'title' ? 'Enter a title between 2 and 200 characters.' : 'Date is required.') : null);
  }

  protected save() {
    const target = this.editing();
    if (!target) return;
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    const body = { entryDate: v.entryDate, title: v.title.trim(), notes: v.notes.trim() || null };
    this.saving.set(true);
    this.dialogError.set(null);
    const req = target === 'new' ? this.api.addHistory(this.patientId(), body) : this.api.updateHistory(this.patientId(), target.id, body);
    req.subscribe({
      next: () => { this.saving.set(false); this.editing.set(null); this.notice.show('History saved.', 'success'); this.load(); },
      error: (e) => { this.saving.set(false); this.serverErrors.set(fieldErrors(e)); this.dialogError.set(errorMessage(e, 'Could not save the entry.')); },
    });
  }

  protected remove() {
    const e = this.confirmDelete();
    if (!e) return;
    this.api.deleteHistory(this.patientId(), e.id).subscribe({
      next: () => { this.confirmDelete.set(null); this.notice.show('Entry deleted.', 'success'); this.load(); },
      error: (err) => { this.confirmDelete.set(null); this.notice.error(errorMessage(err, 'Could not delete the entry.')); },
    });
  }
}
