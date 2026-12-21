import { Component, computed, effect, input, signal } from '@angular/core';
import { previewNote, seriesLabel, viewerLaunchUrl } from '../../../../core/files/dicom-wire';
import { DicomStudy } from '../../../../core/files/file.models';
import { SafeUrlPipe } from '../../../../shared/safe-url.pipe';

/**
 * The real viewer (`modes.dicomViewer = 'http'`): embeds `study.viewerUrl` (for example an OHIF link the
 * backend builds for the study). Same input contract as the mock viewer. If the backend sends no
 * `viewerUrl` the user sees why instead of a blank frame.
 *
 * Constraint for the backend: the viewer URL must be embeddable (no `X-Frame-Options: DENY`, and a
 * `frame-ancestors` that allows the app origin) and must not need a Bearer header (use a short-lived signed
 * link). The "Open in new tab" link covers viewers that refuse to be framed.
 */
@Component({
  selector: 'app-external-dicom-viewer',
  imports: [SafeUrlPipe],
  template: `
    @if (url(); as url) {
      <div class="bar">
        <strong>{{ study().studyDescription }}</strong>
        @if (study().series.length) {
          <select name="series" aria-label="Series" (change)="pick($event)" [disabled]="study().series.length === 1">
            @for (s of study().series; track s.id) { <option [value]="s.id" [selected]="s.id === seriesId()">{{ label(s) }}</option> }
          </select>
        }
        <a [href]="url" target="_blank" rel="noopener noreferrer" class="btn btn-light btn-small">Open in new tab</a>
      </div>
      @if (note(); as n) { <p class="hint">{{ n }}</p> }
      <iframe class="ext" [src]="url | safeUrl" title="DICOM viewer" allowfullscreen></iframe>
    } @else {
      <div class="error-banner" role="alert">The imaging viewer is not configured on the server for this study (no viewer link was returned).</div>
    }
  `,
  styles: [`
    :host { display: grid; gap: 10px; }
    .hint { margin: 0; font-size: 0.8125rem; color: var(--muted, #5b6b7a); }
    .bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .ext { width: 100%; height: var(--preview-h, 70vh); border: 1px solid var(--border); border-radius: var(--radius); background: #000; }
  `],
})
export class ExternalDicomViewer {
  readonly study = input.required<DicomStudy>();
  protected readonly seriesId = signal<string | null>(null);
  protected readonly label = seriesLabel;
  private readonly active = computed(() => this.study().series.find((x) => x.id === this.seriesId()) ?? null);
  /** viewerUrl plus the Study / Series UIDs; with no UIDs (legacy record) the plain viewerUrl is used. */
  protected readonly url = computed(() => viewerLaunchUrl(this.study().viewerUrl, this.study().studyInstanceUid, this.active()?.seriesInstanceUid ?? null));
  protected readonly note = computed(() => { const a = this.active(); return a ? previewNote(a, true) : null; });

  constructor() {
    effect(() => this.seriesId.set(this.study().series[0]?.id ?? null));
  }

  protected pick(e: Event) { this.seriesId.set((e.target as HTMLSelectElement).value); }
}
