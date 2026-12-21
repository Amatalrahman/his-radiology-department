import { NgComponentOutlet } from '@angular/common';
import { Component, effect, inject, input, signal, Type } from '@angular/core';
import { DICOM_VIEWER } from '../../core/files/dicom-viewer.provider';
import { DicomStudy } from '../../core/files/file.models';

/** Shows a study with whichever viewer `modes.dicomViewer` selected. The only place that renders a viewer. */
@Component({
  selector: 'app-study-viewer',
  imports: [NgComponentOutlet],
  template: `
    @if (failed()) { <div class="error-banner" role="alert">The viewer could not be loaded.</div> }
    @else if (viewer(); as v) { <ng-container *ngComponentOutlet="v; inputs: { study: study() }" /> }
    @else { <p class="muted">Loading viewer…</p> }
  `,
})
export class StudyViewer {
  private readonly provider = inject(DICOM_VIEWER);
  readonly study = input.required<DicomStudy>();
  protected readonly viewer = signal<Type<unknown> | null>(null);
  protected readonly failed = signal(false);

  constructor() {
    effect(() => {
      this.provider?.load().then((c) => this.viewer.set(c)).catch(() => this.failed.set(true));
    });
  }
}
