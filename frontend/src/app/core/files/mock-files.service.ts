import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { examStore } from '../exams/mock-exams.service';
import { JsonStore } from '../mock/json-store';
import { mockContext } from '../mock/mock-base';
import { apiError, fileToThumbnail, seedGuid } from '../mock/mock-utils';
import {
  DicomInstanceRef, DicomStudy, DicomUpload, FileQuery, FileRecord, FileUpload, MAX_DICOM_BYTES, validateUpload,
} from './file.models';
import { FilesService } from './files.service';

/** Tiny valid PDF (one blank page) used for seeded report files. */
const SAMPLE_PDF = 'data:application/pdf;base64,JVBERi0xLjQKMSAwIG9iajw8L1R5cGUvQ2F0YWxvZy9QYWdlcyAyIDAgUj4+ZW5kb2JqCjIgMCBvYmo8PC9UeXBlL1BhZ2VzL0tpZHNbMyAwIFJdL0NvdW50IDE+PmVuZG9iagozIDAgb2JqPDwvVHlwZS9QYWdlL1BhcmVudCAyIDAgUi9NZWRpYUJveFswIDAgMzAwIDE0NF0+PmVuZG9iagp0cmFpbGVyPDwvUm9vdCAxIDAgUj4+CiUlRU9G';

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

export const fileStore = new JsonStore<FileRecord & { dataUrl: string }>('his.mock.files.v1', () => {
  const ex = examStore.all().filter((e) => e.status === 'ReportFinalized')[0];
  return ex ? [{
    id: seedGuid('fil00000', 1), patientId: ex.patientId, examId: ex.id, kind: 'Report', fileName: 'radiology-report.pdf',
    contentType: 'application/pdf', sizeBytes: 612, description: 'Signed report', uploadedByName: 'Dr. Amira Haddad',
    uploadedAtUtc: new Date().toISOString(), dataUrl: SAMPLE_PDF,
  }] : [];
});

export const studyStore = new JsonStore<DicomStudy>('his.mock.dicom.v1', () => {
  const ex = examStore.all().find((e) => e.modality === 'MRI' && e.status === 'AwaitingReview') ?? examStore.all()[0];
  if (!ex) return [];
  return [{
    id: seedGuid('dcm00000', 1), patientId: ex.patientId, examId: ex.id, studyDescription: `${ex.modality} ${ex.bodyPart}`,
    studyDateUtc: new Date().toISOString(), modality: ex.modality,
    series: [{ id: seedGuid('ser00000', 1), seriesNumber: 1, description: 'Axial', modality: ex.modality, instanceCount: MOCK_FRAMES }],
    viewerUrl: null, uploadedByName: 'Staff Account', uploadedAtUtc: new Date().toISOString(),
  }];
});

@Injectable()
export class MockFilesService extends FilesService {
  private readonly ctx = mockContext();

  list(q: FileQuery): Observable<FileRecord[]> {
    return this.ctx.run(() => {
      this.ctx.require('files.view');
      return fileStore.all()
        .filter((f) => this.visible(f.patientId))
        .filter((f) => !q.patientId || f.patientId === q.patientId)
        .filter((f) => !q.examId || f.examId === q.examId)
        .filter((f) => !q.kind || f.kind === q.kind)
        .sort((a, b) => b.uploadedAtUtc.localeCompare(a.uploadedAtUtc))
        .map(({ dataUrl: _d, ...rest }) => ({ ...rest }));
    });
  }

  upload(i: FileUpload): Observable<FileRecord> {
    return this.ctx.runAsync(async () => {
      this.ctx.require('files.upload');
      const bad = validateUpload(i.file);
      if (bad) throw apiError(i.file.size > 25 * 1024 * 1024 ? 413 : 400, bad);
      const dataUrl = i.file.type.startsWith('image/') ? await fileToThumbnail(i.file, 1400) : await toDataUrl(i.file);
      const rec = { id: crypto.randomUUID(), patientId: i.patientId, examId: i.examId, kind: i.kind, fileName: i.file.name,
        contentType: i.file.type, sizeBytes: i.file.size, description: i.description, uploadedByName: this.ctx.auth.user()?.fullName ?? 'Unknown',
        uploadedAtUtc: new Date().toISOString(), dataUrl };
      fileStore.add(rec);
      const { dataUrl: _d, ...out } = rec;
      return out;
    });
  }

  delete(id: string): Observable<void> {
    return this.ctx.run(() => {
      this.ctx.require('files.delete');
      if (!fileStore.find(id)) throw apiError(404, 'File not found.');
      fileStore.remove(id);
    });
  }

  contentUrl(id: string): string { return fileStore.find(id)?.dataUrl ?? ''; }

  listStudies(q: { patientId?: string; examId?: string }): Observable<DicomStudy[]> {
    return this.ctx.run(() => {
      this.ctx.require('files.view');
      return studyStore.all().filter((s) => this.visible(s.patientId))
        .filter((s) => !q.patientId || s.patientId === q.patientId).filter((s) => !q.examId || s.examId === q.examId)
        .map((s) => structuredClone(s));
    });
  }

  getStudy(id: string): Observable<DicomStudy> {
    return this.ctx.run(() => {
      this.ctx.require('files.view');
      const s = studyStore.find(id);
      if (!s) throw apiError(404, 'Study not found.');
      return structuredClone(s);
    });
  }

  uploadStudy(i: DicomUpload): Observable<DicomStudy> {
    return this.ctx.run(() => {
      this.ctx.require('files.upload');
      if (!i.files.length) throw apiError(400, 'Choose at least one .dcm file.');
      if (i.files.some((f) => !/\.(dcm|dicom)$/i.test(f.name))) throw apiError(400, 'Only .dcm files can be uploaded as a DICOM study.');
      const total = i.files.reduce((n, f) => n + f.size, 0);
      if (total > MAX_DICOM_BYTES) throw apiError(413, 'The study is larger than 500 MB.');
      const ex = i.examId ? examStore.find(i.examId) : undefined;
      const s: DicomStudy = {
        id: crypto.randomUUID(), patientId: i.patientId, examId: i.examId, studyDescription: ex ? `${ex.modality} ${ex.bodyPart}` : 'Uploaded study',
        studyDateUtc: new Date().toISOString(), modality: ex?.modality ?? 'OT',
        series: [{ id: crypto.randomUUID(), seriesNumber: 1, description: 'Series 1', modality: ex?.modality ?? 'OT', instanceCount: i.files.length }],
        viewerUrl: null, uploadedByName: this.ctx.auth.user()?.fullName ?? 'Unknown', uploadedAtUtc: new Date().toISOString(),
      };
      return structuredClone(studyStore.add(s));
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
      const series = studyStore.all().flatMap((s) => s.series).find((x) => x.id === seriesId);
      const n = series?.instanceCount ?? MOCK_FRAMES;
      return Array.from({ length: n }, (_, i) => ({ id: `${seriesId}:${i + 1}`, instanceNumber: i + 1,
        renderedUrl: frameSvg(series?.description ?? 'Series', i + 1, n) }));
    });
  }

  private visible(patientId: string): boolean {
    const u = this.ctx.auth.user();
    return !!u && (u.role !== 'Patient' || u.patientId === patientId);
  }
}

function toDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}
