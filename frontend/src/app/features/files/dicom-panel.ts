import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { DICOM_VIEWER } from '../../core/files/dicom-viewer.provider';
import { DicomAccess } from '../../core/files/dicom-access.service';
import { seriesLabel, studyWarnings, summarize } from '../../core/files/dicom-wire';
import { DicomStudy, DicomUploadResult, MAX_DICOM_BYTES } from '../../core/files/file.models';
import { formatBytes } from '../../core/format';
import { errorMessage } from '../../core/http-errors';
import { NoticeService } from '../../core/notice.service';
import { CairoDatePipe } from '../../shared/cairo-date.pipe';
import { Modal } from '../../shared/modal/modal';
import { StudyViewer } from './study-viewer';

/** DICOM studies for a patient or exam, grouped Study -> Series: upload .dcm files, see the grouping, open the viewer. */
@Component({
  selector: 'app-dicom-panel',
  imports: [CairoDatePipe, Modal, StudyViewer],
  templateUrl: './dicom-panel.html',
})
export class DicomPanel {
  private readonly api = inject(DicomAccess);
  private readonly notice = inject(NoticeService);
  private readonly auth = inject(AuthService);
  protected readonly hasViewer = inject(DICOM_VIEWER, { optional: true }) !== null;

  readonly patientId = input.required<string>();
  readonly examId = input<string | null>(null);

  protected readonly canUpload = computed(() => this.auth.can('files.upload'));
  protected readonly canDelete = computed(() => this.auth.can('files.delete') && this.api.canDeleteStudies);
  protected readonly patientLevelOnly = computed(() => !!this.examId() && !this.api.studiesLinkedToExam);
  protected readonly bytes = formatBytes;
  protected readonly label = seriesLabel;
  protected readonly warningsOf = studyWarnings;
  protected total(s: DicomStudy) { return s.series.reduce((n, x) => n + x.instanceCount, 0); }

  protected readonly studies = signal<DicomStudy[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly viewing = signal<DicomStudy | null>(null);
  protected readonly picked = signal<File[]>([]);
  protected readonly pickError = signal<string | null>(null);
  protected readonly uploading = signal(false);
  protected readonly toDelete = signal<DicomStudy | null>(null);
  protected readonly lastUpload = signal<DicomUploadResult | null>(null);

  protected readonly summary = computed(() => summarize(this.studies().map((study) => ({ study, warnings: studyWarnings(study) }))));
  protected readonly uploadSummary = computed(() => {
    const r = this.lastUpload();
    return r ? summarize(r.studies.map((study) => ({ study, warnings: studyWarnings(study) }))) : null;
  });

  constructor() {
    effect(() => { this.patientId(); this.examId(); this.load(); });
  }

  private load() {
    this.loading.set(true);
    this.error.set(null);
    this.api.listStudies(this.patientId(), this.examId()).subscribe({
      next: (r) => { this.studies.set(r); this.loading.set(false); },
      error: (e) => { this.error.set(errorMessage(e, 'Could not load the imaging studies.')); this.loading.set(false); },
    });
  }

  protected onPick(e: Event) {
    const input = e.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    const bad = files.find((f) => !/\.(dcm|dicom)$/i.test(f.name));
    const total = files.reduce((n, f) => n + f.size, 0);
    this.pickError.set(bad ? `"${bad.name}" is not a .dcm file.` : total > MAX_DICOM_BYTES ? 'The selection is larger than 500 MB.' : null);
    this.picked.set(this.pickError() ? [] : files);
    if (this.pickError()) input.value = '';
  }

  protected upload(input: HTMLInputElement) {
    if (!this.picked().length) { this.pickError.set('Choose one or more .dcm files.'); return; }
    this.uploading.set(true);
    this.pickError.set(null);
    this.api.upload({ files: this.picked(), patientId: this.patientId(), examId: this.examId() }).subscribe({
      next: (r) => {
        this.uploading.set(false);
        this.picked.set([]);
        input.value = '';
        this.lastUpload.set(r);
        if (r.failed.length) this.notice.error(`${r.failed.length} of ${r.uploaded + r.failed.length} files were rejected.`);
        else this.notice.show(`${r.uploaded} image${r.uploaded === 1 ? '' : 's'} uploaded.`, 'success');
        this.load();
        if (r.studies.length === 1 && this.hasViewer) this.viewing.set(r.studies[0]);
      },
      error: (e) => { this.uploading.set(false); this.pickError.set(errorMessage(e, 'The upload failed.')); },
    });
  }

  /** Opens the viewer only after the study passes the same scoping check as the list. */
  protected open(s: DicomStudy) {
    this.api.getStudy(s.id).subscribe({
      next: (fresh) => this.viewing.set(fresh),
      error: (e) => this.notice.error(errorMessage(e, 'Could not open the study.')),
    });
  }

  protected remove() {
    const s = this.toDelete();
    if (!s) return;
    this.api.delete(s).subscribe({
      next: () => { this.toDelete.set(null); if (this.viewing()?.id === s.id) this.viewing.set(null); this.notice.show('Study deleted.', 'success'); this.load(); },
      error: (e) => { this.toDelete.set(null); this.notice.error(errorMessage(e, 'Could not delete the study.')); },
    });
  }
}
