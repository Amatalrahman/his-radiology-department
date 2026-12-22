import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { DicomInstanceRef, DicomStudy } from '../../core/files/file.models';
import { DicomAccess } from '../../core/files/dicom-access.service';
import { errorMessage } from '../../core/http-errors';
import { AuthImage } from '../../shared/auth-image/auth-image';

/**
 * Stack viewer for one DICOM study. The backend renders each instance to an image
 * (GET /radiology-scans/{id}/frames/{index}/rendered), so the browser needs no DICOM decoder.
 * Controls: scroll wheel / arrow keys / slider to change slice, zoom, brightness and contrast.
 * `study.viewerUrl` (when the backend provides one) adds an "Open in full viewer" link: the hook for OHIF.
 */
@Component({
  selector: 'app-dicom-viewer',
  imports: [AuthImage],
  templateUrl: './dicom-viewer.html',
  styleUrl: './dicom-viewer.css',
})
export class DicomViewer {
  private readonly api = inject(DicomAccess);

  readonly study = input.required<DicomStudy>();

  protected readonly seriesId = signal<string | null>(null);
  protected readonly instances = signal<DicomInstanceRef[]>([]);
  protected readonly index = signal(0);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly frameError = signal<string | null>(null);
  protected readonly zoom = signal(1);
  protected readonly brightness = signal(100);
  protected readonly contrast = signal(100);

  protected readonly current = computed(() => this.instances()[this.index()] ?? null);
  protected readonly filter = computed(() => `brightness(${this.brightness()}%) contrast(${this.contrast()}%)`);

  constructor() {
    // pick the first series whenever the study changes
    effect(() => {
      const s = this.study();
      this.seriesId.set(s.series[0]?.id ?? null);
    });
    effect((onCleanup) => {
      const id = this.seriesId();
      this.instances.set([]);
      this.index.set(0);
      this.error.set(null);
      if (!id) return;
      this.loading.set(true);
      const sub = this.api.instances(this.study(), id).subscribe({
        next: (r) => { this.instances.set(r); this.loading.set(false); },
        error: (e) => { this.error.set(errorMessage(e, 'Could not load the images.')); this.loading.set(false); },
      });
      onCleanup(() => sub.unsubscribe());
    });
    effect(() => { this.current(); this.frameError.set(null); });
  }

  protected imageFailed(error: unknown) {
    this.frameError.set((error as { status?: number })?.status === 415
      ? 'This image uses a DICOM format the server cannot render.'
      : errorMessage(error, 'This frame could not be displayed. Try another frame or reopen the series.'));
  }

  protected setSeries(e: Event) { this.seriesId.set((e.target as HTMLSelectElement).value); }
  protected go(delta: number) {
    const n = this.instances().length;
    if (n) this.index.update((i) => Math.min(n - 1, Math.max(0, i + delta)));
  }
  protected jump(e: Event) { this.index.set(+(e.target as HTMLInputElement).value); }
  protected onWheel(e: WheelEvent) { e.preventDefault(); this.go(e.deltaY > 0 ? 1 : -1); }
  protected onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); this.go(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); this.go(-1); }
    else if (e.key === '+' || e.key === '=') this.zoomBy(0.25);
    else if (e.key === '-') this.zoomBy(-0.25);
  }
  protected zoomBy(d: number) { this.zoom.update((z) => Math.min(4, Math.max(0.5, +(z + d).toFixed(2)))); }
  protected reset() { this.zoom.set(1); this.brightness.set(100); this.contrast.set(100); }
  protected setBrightness(e: Event) { this.brightness.set(+(e.target as HTMLInputElement).value); }
  protected setContrast(e: Event) { this.contrast.set(+(e.target as HTMLInputElement).value); }
}
