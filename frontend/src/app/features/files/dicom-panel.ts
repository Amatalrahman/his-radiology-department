import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { AuthService } from '../../core/auth/auth.service';
import { DICOM_VIEWER } from '../../core/files/dicom-viewer.provider';
import { DicomStudy, MAX_DICOM_BYTES } from '../../core/files/file.models';
import { FilesService } from '../../core/files/files.service';
import { formatBytes } from '../../core/format';
import { errorMessage } from '../../core/http-errors';
import { NoticeService } from '../../core/notice.service';
import { CairoDatePipe } from '../../shared/cairo-date.pipe';
import { Modal } from '../../shared/modal/modal';
import { StudyViewer } from './study-viewer';

/** DICOM studies for a patient or exam: upload .dcm files, open the viewer. */
@Component({
  selector: 'app-dicom-panel',
  imports: [CairoDatePipe, Modal, StudyViewer],
  templateUrl: './dicom-panel.html',
})
export class DicomPanel {
  private readonly api = inject(FilesService);
  private readonly notice = inject(NoticeService);
  private readonly auth = inject(AuthService);
  protected readonly hasViewer = inject(DICOM_VIEWER, { optional: true }) !== null;

  readonly patientId = input.required<string>();
  readonly examId = input<string | null>(null);

  protected readonly canUpload = computed(() => this.auth.can('files.upload'));
  protected readonly canDelete = computed(() => this.auth.can('files.delete'));
  protected readonly bytes = formatBytes;

  protected readonly studies = signal<DicomStudy[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly viewing = signal<DicomStudy | null>(null);
  protected readonly picked = signal<File[]>([]);
  protected readonly pickError = signal<string | null>(null);
  protected readonly uploading = signal(false);
  protected readonly toDelete = signal<DicomStudy | null>(null);

  constructor() {
    effect(() => { this.patientId(); this.examId(); this.load(); });
  }

  private load() {
    this.loading.set(true);
    this.error.set(null);
    this.api.listStudies({ patientId: this.patientId(), examId: this.examId() ?? undefined }).subscribe({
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
    this.api.uploadStudy({ files: this.picked(), patientId: this.patientId(), examId: this.examId() }).subscribe({
      next: (s) => {
        this.uploading.set(false);
        this.picked.set([]);
        input.value = '';
        this.notice.show('Study uploaded.', 'success');
        this.load();
        this.viewing.set(s);
      },
      error: (e) => { this.uploading.set(false); this.pickError.set(errorMessage(e, 'The upload failed.')); },
    });
  }

  protected remove() {
    const s = this.toDelete();
    if (!s) return;
    this.api.deleteStudy(s.id).subscribe({
      next: () => { this.toDelete.set(null); if (this.viewing()?.id === s.id) this.viewing.set(null); this.notice.show('Study deleted.', 'success'); this.load(); },
      error: (e) => { this.toDelete.set(null); this.notice.error(errorMessage(e, 'Could not delete the study.')); },
    });
  }

  protected total(s: DicomStudy) { return s.series.reduce((n, x) => n + x.instanceCount, 0); }
}
