import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { examStore } from '../exams/mock-exams.service';
import { JsonStore } from '../mock/json-store';
import { mockContext } from '../mock/mock-base';
import { apiError, seedGuid } from '../mock/mock-utils';
import {
  DicomInstanceRef, DicomStudy, DicomUpload, DicomUploadResult, MAX_DICOM_BYTES,
} from './file.models';
import { readDicomHeader, studyWarnings, UNSUPPORTED_MODALITY } from './dicom-wire';
import { FilesService } from './files.service';

/** Synthetic greyscale "slice" so the viewer has something real to scroll and zoom. */
function frameSvg(label: string, n: number, total: number): string {
  const r = 30 + (n / Math.max(1, total)) * 70;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#050607"/>
  <ellipse cx="256" cy="256" rx="${r + 120}" ry="${r + 150}" fill="#3b3f44"/>
  <ellipse cx="256" cy="256" rx="${r + 90}" ry="${r + 120}" fill="#7d838a"/>
  <ellipse cx="230" cy="240" rx="${r * 0.6}" ry="${r * 0.8}" fill="#b4bac0" opacity=".7"/>
  <ellipse cx="290" cy="270" rx="${r * 0.5}" ry="${r * 0.6}" fill="#555b61" opacity=".8"/>
  <text x="16" y="28" fill="#9ad" font-family="monospace" font-size="16">${label}</text>
  <text x="16" y="496" fill="#9ad" font-family="monospace" font-size="16">IM ${n} / ${total}  (synthetic mock frame)</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const MOCK_FRAMES = 24;

/** Deterministic UIDs for the seed. Real ones come from the DICOM header (the backend reads them with fo-dicom). */
const uid = (n: number) => `1.2.826.0.1.3680043.8.498.${n}`;

export const studyStore = new JsonStore<DicomStudy>('his.mock.dicom.v2', () => {
  const ex = examStore.all().find((e) => e.modality === 'MRI' && e.status === 'AwaitingReview') ?? examStore.all()[0];
  if (!ex) return [];
  const now = new Date().toISOString();
  const by = 'Staff Account';
  return [
    {
      // a normal study: stackable series plus a one-slice localizer (2D only)
      id: seedGuid('dcm00000', 1), studyInstanceUid: uid(1001), patientId: ex.patientId, examId: ex.id, studyDescription: `${ex.modality} ${ex.bodyPart}`,
      studyDateUtc: now, modality: ex.modality,
      series: [
        { id: seedGuid('ser00000', 1), seriesInstanceUid: uid(1001001), seriesNumber: 1, description: 'Axial', modality: ex.modality, instanceCount: MOCK_FRAMES },
        { id: seedGuid('ser00000', 2), seriesInstanceUid: uid(1001002), seriesNumber: 2, description: 'Sagittal', modality: ex.modality, instanceCount: 8 },
        { id: seedGuid('ser00000', 3), seriesInstanceUid: uid(1001003), seriesNumber: 3, description: 'Localizer', modality: ex.modality, instanceCount: 1 },
      ],
      viewerUrl: null, uploadedByName: by, uploadedAtUtc: now,
    },
    {
      // legacy record the backend stored before UIDs were required: no study or series UID
      id: seedGuid('dcm00000', 2), studyInstanceUid: null, patientId: ex.patientId, examId: null, studyDescription: 'Legacy upload (no UIDs)',
      studyDateUtc: now, modality: 'CT',
      series: [{ id: seedGuid('ser00000', 4), seriesInstanceUid: null, seriesNumber: 1, description: 'No series UID', modality: 'CT', instanceCount: 6 }],
      viewerUrl: null, uploadedByName: by, uploadedAtUtc: now,
    },
  ];
});

const MODALITY_FROM_ENUM: Record<string, string> = { MRI: 'MRI', CT: 'CT', XRAY: 'XRay', ULTRASOUND: 'Ultrasound' };

@Injectable()
export class MockFilesService extends FilesService {
  private readonly ctx = mockContext();

  readonly studiesLinkedToExam = true;
  readonly canDeleteStudies = true;

  listStudies(q: { patientId?: string; examId?: string }): Observable<DicomStudy[]> {
    return this.ctx.run(() => {
      this.ctx.require('files.view');
      return studyStore.all().filter((s) => this.visible(s.patientId))
        .filter((s) => !q.patientId || s.patientId === q.patientId).filter((s) => !q.examId || s.examId === q.examId)
        .map((s) => ({ ...structuredClone(s), warnings: studyWarnings(s) }));
    });
  }

  getStudy(id: string): Observable<DicomStudy> {
    return this.ctx.run(() => {
      this.ctx.require('files.view');
      const s = studyStore.find(id);
      if (!s || !this.visible(s.patientId)) throw apiError(404, 'Study not found.');
      return { ...structuredClone(s), warnings: studyWarnings(s) };
    });
  }

  /** Like `POST /radiology-scans/upload`: each file is read for its UIDs and modality, bad files are reported, files join studies by UID. */
  uploadStudy(i: DicomUpload): Observable<DicomUploadResult> {
    return this.ctx.runAsync(async () => {
      this.ctx.require('files.upload');
      if (!i.files.length) throw apiError(400, 'Choose at least one .dcm file.');
      if (i.files.some((f) => !/\.(dcm|dicom)$/i.test(f.name))) throw apiError(400, 'Only .dcm files can be uploaded as a DICOM study.');
      if (i.files.reduce((n, f) => n + f.size, 0) > MAX_DICOM_BYTES) throw apiError(413, 'The study is larger than 500 MB.');
      const ex = i.examId ? examStore.find(i.examId) : undefined;
      const by = this.ctx.auth.user()?.fullName ?? 'Unknown';
      const failed: DicomUploadResult['failed'] = [];
      const touched = new Set<string>();
      let uploaded = 0;
      for (const file of i.files) {
        const head = readDicomHeader(new Uint8Array(await file.slice(0, 65536).arrayBuffer()));
        if ('error' in head) { failed.push({ name: file.name, message: head.error }); continue; }
        const modality = MODALITY_FROM_ENUM[head.modality] ?? UNSUPPORTED_MODALITY;
        const now = new Date().toISOString();
        let study = studyStore.all().find((s) => s.patientId === i.patientId && s.studyInstanceUid === head.studyInstanceUid);
        if (!study) {
          study = studyStore.add({
            id: crypto.randomUUID(), studyInstanceUid: head.studyInstanceUid, patientId: i.patientId, examId: i.examId,
            studyDescription: ex ? `${ex.modality} ${ex.bodyPart}` : `${modality} study`, studyDateUtc: now, modality, series: [],
            viewerUrl: null, uploadedByName: by, uploadedAtUtc: now,
          });
        }
        const series = study.series.find((x) => x.seriesInstanceUid === head.seriesInstanceUid);
        const next: DicomStudy = {
          ...study, uploadedAtUtc: now,
          series: series
            ? study.series.map((x) => (x === series ? { ...x, instanceCount: x.instanceCount + 1 } : x))
            : [...study.series, { id: crypto.randomUUID(), seriesInstanceUid: head.seriesInstanceUid, seriesNumber: study.series.length + 1,
                description: `Series ${study.series.length + 1}`, modality, instanceCount: 1 }],
        };
        studyStore.update(next.id, next);
        touched.add(next.id);
        uploaded++;
      }
      const studies = studyStore.all().filter((s) => touched.has(s.id)).map((s) => ({ ...structuredClone(s), warnings: studyWarnings(s) }));
      if (!uploaded && failed.length === i.files.length) throw apiError(400, failed.length === 1 ? failed[0].message : `None of the ${failed.length} files is a usable DICOM file. ${failed[0].message}`);
      return { studies, uploaded, failed };
    });
  }

  deleteStudy(id: string): Observable<void> {
    return this.ctx.run(() => {
      this.ctx.require('files.delete');
      studyStore.remove(id);
    });
  }

  instances(seriesId: string): Observable<DicomInstanceRef[]> {
    return this.ctx.run(() => {
      this.ctx.require('files.view');
      const owner = studyStore.all().find((s) => s.series.some((x) => x.id === seriesId));
      if (owner && !this.visible(owner.patientId)) throw apiError(404, 'Series not found.');
      const series = owner?.series.find((x) => x.id === seriesId);
      const n = series?.instanceCount ?? 0;
      return Array.from({ length: n }, (_, i) => ({ id: `${seriesId}:${i + 1}`, instanceNumber: i + 1,
        renderedUrl: frameSvg(series?.description ?? 'Series', i + 1, n) }));
    });
  }

  private visible(patientId: string): boolean {
    const u = this.ctx.auth.user();
    return !!u && (u.role !== 'Patient' || u.patientId === patientId);
  }
}
