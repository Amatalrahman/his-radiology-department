import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { switchMap } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { EXAM_STATUSES, Exam, OUTCOMES, Outcome } from '../../core/exams/exam.models';
import { PatientAccess } from '../../core/patients/patient-access.service';
import { ADVANCE_LABEL, MODALITY_LABEL, canAdvance, nextStatus, reportEditable, reportErrors, stageIndex } from '../../core/exams/exam.rules';
import { ExamsService } from '../../core/exams/exams.service';
import { humanize } from '../../core/format';
import { conflictAwareMessage, errorMessage, fieldErrors, isNotFound } from '../../core/http-errors';
import { NoticeService } from '../../core/notice.service';
import { CairoDatePipe } from '../../shared/cairo-date.pipe';
import { Modal } from '../../shared/modal/modal';
import { StatusBadge } from '../../shared/status-badge/status-badge';
import { DicomPanel } from '../files/dicom-panel';
import { FilesPanel } from '../files/files-panel';

@Component({
  selector: 'app-exam-detail',
  imports: [ReactiveFormsModule, RouterLink, CairoDatePipe, Modal, StatusBadge, FilesPanel, DicomPanel],
  templateUrl: './exam-detail.html',
})
export class ExamDetail {
  private readonly api = inject(ExamsService);
  private readonly fb = inject(FormBuilder);
  private readonly notice = inject(NoticeService);
  private readonly access = inject(PatientAccess);
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id') ?? '';
  protected readonly auth = inject(AuthService);

  protected readonly stages = EXAM_STATUSES;
  protected readonly outcomes = OUTCOMES;
  protected readonly modalityLabel = MODALITY_LABEL;
  protected readonly humanize = humanize;
  protected readonly stageIndex = stageIndex;

  protected readonly exam = signal<Exam | null>(null);
  protected readonly loading = signal(true);
  protected readonly notFound = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  /** Patients only see a report once it is final; draft text stays with the clinical team. */
  protected readonly visibleReport = computed(() => {
    const r = this.exam()?.report;
    return r && (r.finalizedAtUtc || this.auth.role() !== 'Patient') ? r : null;
  });
  protected readonly next = computed(() => { const e = this.exam(); return e ? nextStatus(e.status) : null; });
  protected readonly mayAdvance = computed(() => { const e = this.exam(); return !!e && canAdvance(this.auth.role() ?? undefined, e); });
  protected readonly advanceLabel = computed(() => (this.next() ? ADVANCE_LABEL[this.next()!] : ''));
  /** Only the Radiologist writes and finalizes the report, while the exam is awaiting review. */
  protected readonly editing = computed(() => { const e = this.exam(); return !!e && reportEditable(e) && this.auth.can('exams.report'); });
  /** Finalize is the "advance" for AwaitingReview and goes through the report form, not the generic button. */
  protected readonly showAdvanceButton = computed(() => this.mayAdvance() && this.next() !== 'ReportFinalized');

  protected readonly confirming = signal<'advance' | 'finalize' | null>(null);
  protected readonly note = new FormControl('', { nonNullable: true });
  protected readonly dialogError = signal<string | null>(null);
  protected readonly reportError = signal<string | null>(null);
  protected readonly reportErrors = signal<Record<string, string[]>>({});
  protected readonly saving = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    findings: ['', Validators.maxLength(8000)],
    impression: ['', Validators.maxLength(4000)],
    outcome: ['Normal' as Outcome],
    followUpRecommended: [false],
    recommendation: [''],
    followUpInDays: [null as number | null],
  });

  constructor() {
    this.api.get(this.id).subscribe({
      next: (e) => { this.set(e); this.loading.set(false); },
      error: (e) => {
        this.loading.set(false);
        if (isNotFound(e)) this.notFound.set(true);
        else this.error.set(errorMessage(e, 'Could not load the exam.'));
      },
    });
  }

  private set(e: Exam) {
    this.exam.set(e);
    const r = e.report;
    this.form.reset({
      findings: r?.findings ?? '', impression: r?.impression ?? '', outcome: r?.outcome ?? 'Normal',
      followUpRecommended: r?.followUp.recommended ?? false, recommendation: r?.followUp.recommendation ?? '', followUpInDays: r?.followUp.followUpInDays ?? null,
    });
  }

  protected openAdvance() { this.note.reset(''); this.dialogError.set(null); this.confirming.set('advance'); }

  protected advance() {
    const to = this.next();
    if (!to) return;
    this.busy.set(true);
    this.dialogError.set(null);
    this.api.advance(this.id, to, this.note.value.trim() || null).subscribe({
      next: (e) => { this.busy.set(false); this.confirming.set(null); this.set(e); this.access.refresh(); this.notice.show(`Exam is now ${humanize(e.status).toLowerCase()}.`, 'success'); },
      error: (e) => { this.busy.set(false); this.dialogError.set(conflictAwareMessage(e, 'Could not update the exam.', 'The exam cannot move to that stage right now.')); },
    });
  }

  private reportBody() {
    const v = this.form.getRawValue();
    return {
      findings: v.findings, impression: v.impression, outcome: v.outcome,
      followUp: {
        recommended: v.followUpRecommended, recommendation: v.followUpRecommended ? v.recommendation : null,
        followUpInDays: v.followUpRecommended ? v.followUpInDays : null,
      },
    };
  }

  protected saveDraft() {
    this.reportError.set(null);
    this.reportErrors.set({});
    this.saving.set(true);
    this.api.saveReport(this.id, this.reportBody()).subscribe({
      next: (e) => { this.saving.set(false); this.set(e); this.access.refresh(); this.notice.show('Report saved.', 'success'); },
      error: (e) => { this.saving.set(false); this.reportErrors.set(fieldErrors(e)); this.reportError.set(conflictAwareMessage(e, 'Could not save the report.', 'The report can no longer be edited.')); },
    });
  }

  protected askFinalize() {
    const errs = reportErrors(this.reportBody());
    this.reportErrors.set(errs);
    if (Object.keys(errs).length) { this.reportError.set('Complete the report before finalizing.'); return; }
    this.reportError.set(null);
    this.dialogError.set(null);
    this.confirming.set('finalize');
  }

  /** Save the latest text, then move to ReportFinalized (the server re-validates both steps). */
  protected finalize() {
    this.busy.set(true);
    this.dialogError.set(null);
    this.api.saveReport(this.id, this.reportBody()).pipe(switchMap(() => this.api.advance(this.id, 'ReportFinalized', null))).subscribe({
      next: (e) => { this.busy.set(false); this.confirming.set(null); this.set(e); this.access.refresh(); this.notice.show('Report finalized.', 'success'); },
      error: (e) => { this.busy.set(false); this.dialogError.set(conflictAwareMessage(e, 'Could not finalize the report.', 'The report could not be finalized. Check that it is complete.')); },
    });
  }

  protected err(name: string) { return this.reportErrors()[name]?.[0] ?? null; }
}
