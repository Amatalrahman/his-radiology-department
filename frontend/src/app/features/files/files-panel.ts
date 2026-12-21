import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { AuthBlobService } from '../../core/blob/auth-blob.service';
import { FILE_KINDS, FileKind, FileRecord, ALLOWED_FILE_ACCEPT, isImage, isPdf, validateUpload } from '../../core/files/file.models';
import { FilesService } from '../../core/files/files.service';
import { formatBytes } from '../../core/format';
import { errorMessage } from '../../core/http-errors';
import { NoticeService } from '../../core/notice.service';
import { CairoDatePipe } from '../../shared/cairo-date.pipe';
import { Modal } from '../../shared/modal/modal';
import { SafeUrlPipe } from '../../shared/safe-url.pipe';

/** Scans, reports and referral letters for a patient (optionally narrowed to one exam). */
@Component({
  selector: 'app-files-panel',
  imports: [ReactiveFormsModule, CairoDatePipe, Modal, SafeUrlPipe],
  templateUrl: './files-panel.html',
})
export class FilesPanel {
  private readonly api = inject(FilesService);
  private readonly blobs = inject(AuthBlobService);
  private readonly notice = inject(NoticeService);
  private readonly auth = inject(AuthService);

  readonly patientId = input.required<string>();
  readonly examId = input<string | null>(null);

  protected readonly kinds = FILE_KINDS;
  protected readonly accept = ALLOWED_FILE_ACCEPT;
  protected readonly bytes = formatBytes;
  protected readonly canUpload = computed(() => this.auth.can('files.upload'));
  protected readonly canDelete = computed(() => this.auth.can('files.delete'));

  protected readonly files = signal<FileRecord[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly kind = new FormControl<FileKind>('Scan', { nonNullable: true });
  protected readonly description = new FormControl('', { nonNullable: true });
  protected readonly picked = signal<File | null>(null);
  protected readonly pickError = signal<string | null>(null);
  protected readonly uploading = signal(false);

  protected readonly preview = signal<{ file: FileRecord; url: string | null; failed: boolean } | null>(null);
  protected readonly toDelete = signal<FileRecord | null>(null);

  constructor() {
    effect(() => { this.patientId(); this.examId(); this.load(); });
  }

  private load() {
    this.loading.set(true);
    this.error.set(null);
    this.api.list({ patientId: this.patientId(), examId: this.examId() ?? undefined }).subscribe({
      next: (r) => { this.files.set(r); this.loading.set(false); },
      error: (e) => { this.error.set(errorMessage(e, 'Could not load the files.')); this.loading.set(false); },
    });
  }

  protected onPick(e: Event) {
    const input = e.target as HTMLInputElement;
    const f = input.files?.[0] ?? null;
    this.pickError.set(f ? validateUpload(f) : null);
    this.picked.set(f && !validateUpload(f) ? f : null);
    if (this.pickError()) input.value = '';
  }

  protected upload(input: HTMLInputElement) {
    const file = this.picked();
    if (!file) { this.pickError.set('Choose a file first.'); return; }
    this.uploading.set(true);
    this.api.upload({ file, patientId: this.patientId(), examId: this.examId(), kind: this.kind.value, description: this.description.value.trim() || null }).subscribe({
      next: () => {
        this.uploading.set(false);
        this.picked.set(null);
        this.description.reset('');
        input.value = '';
        this.notice.show('File uploaded.', 'success');
        this.load();
      },
      error: (e) => { this.uploading.set(false); this.pickError.set(errorMessage(e, 'The upload failed.')); },
    });
  }

  protected canPreview(f: FileRecord) { return isImage(f.contentType) || isPdf(f.contentType); }
  protected isImg(f: FileRecord) { return isImage(f.contentType); }

  protected open(f: FileRecord) {
    this.preview.set({ file: f, url: null, failed: false });
    this.blobs.objectUrl(this.api.contentUrl(f.id)).subscribe({
      next: (url) => this.preview.update((p) => (p && p.file.id === f.id ? { ...p, url } : p)),
      error: () => this.preview.update((p) => (p ? { ...p, failed: true } : p)),
    });
  }

  protected closePreview() {
    const p = this.preview();
    if (p?.url) URL.revokeObjectURL(p.url);
    this.preview.set(null);
  }

  protected download(f: FileRecord) {
    this.blobs.download(this.api.contentUrl(f.id), f.fileName).subscribe({ error: (e) => this.notice.error(errorMessage(e, 'The download failed.')) });
  }

  protected remove() {
    const f = this.toDelete();
    if (!f) return;
    this.api.delete(f.id).subscribe({
      next: () => { this.toDelete.set(null); this.notice.show('File deleted.', 'success'); this.load(); },
      error: (e) => { this.toDelete.set(null); this.notice.error(errorMessage(e, 'Could not delete the file.')); },
    });
  }
}
