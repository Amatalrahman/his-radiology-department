import { InjectionToken, Type } from '@angular/core';

/**
 * The seam between the DICOM panel and whatever shows a study.
 *
 * `environment.modes.dicomViewer` picks the provider (core/providers.ts is the only file that names a viewer):
 *   'mock' → built-in placeholder stack viewer (features/files/viewers/mock). Works on `renderedUrl` slices,
 *            including the synthetic frames of the mock files service. Delete the folder when the real viewer lands.
 *   'http' → the real viewer, embedded from `DicomStudy.viewerUrl` (features/files/viewers/external).
 *   'off'  → no viewer; the "View" button is hidden.
 *
 * Contract for any viewer component: standalone, one required input `study: DicomStudy`, no outputs,
 * sizes itself with `var(--preview-h)` / `var(--stage-max)` so the full-screen modal can enlarge it.
 */
export interface DicomViewerProvider {
  readonly kind: 'builtin' | 'external';
  /** Lazy, so a viewer that is not selected never loads (and can be deleted without touching the panel). */
  load(): Promise<Type<unknown>>;
}

/** `null` when the viewer is off. */
export const DICOM_VIEWER = new InjectionToken<DicomViewerProvider | null>('DICOM_VIEWER');
