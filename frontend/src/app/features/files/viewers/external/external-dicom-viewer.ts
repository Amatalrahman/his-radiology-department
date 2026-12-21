import { Component, input } from '@angular/core';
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
    @if (study().viewerUrl; as url) {
      <div class="bar">
        <strong>{{ study().studyDescription }}</strong>
        <a [href]="url" target="_blank" rel="noopener noreferrer" class="btn btn-light btn-small">Open in new tab</a>
      </div>
      <iframe class="ext" [src]="url | safeUrl" title="DICOM viewer" allowfullscreen></iframe>
    } @else {
      <div class="error-banner" role="alert">The imaging viewer is not configured on the server for this study (no viewer link was returned).</div>
    }
  `,
  styles: [`
    :host { display: grid; gap: 10px; }
    .bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
    .ext { width: 100%; height: var(--preview-h, 70vh); border: 1px solid var(--border); border-radius: var(--radius); background: #000; }
  `],
})
export class ExternalDicomViewer {
  readonly study = input.required<DicomStudy>();
}
