import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, concatMap, from, map, of, switchMap, throwError, toArray } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { errorMessage } from '../http-errors';
import { queryRecord } from '../paging';
import { GroupedStudy, groupScans, ScanWire } from './dicom-wire';
import { DicomInstanceRef, DicomStudy, DicomUpload, DicomUploadResult, FileQuery, FileRecord, FileUpload } from './file.models';
import { FilesService } from './files.service';

interface Paged<T> { items: T[]; page: number; pageSize: number; totalCount: number; totalPages: number }
const PAGE_SIZE = 100;
const MAX_PAGES = 20;

/**
 * Files stay on `/files` (no backend endpoint yet, see backend-requests.md). DICOM talks to the backend's
 * `api/radiology-scans`: Staff/Radiologist/Referring physician use `GET search`, the Patient role uses `GET my/search`.
 * Each row is one uploaded .dcm instance; `groupScans` builds Study -> Series from the UIDs.
 */
@Injectable()
export class HttpFilesService extends FilesService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly files = `${environment.apiBaseUrl}/files`;
  private readonly scans = `${environment.apiBaseUrl}/radiology-scans`;
  private readonly enc = encodeURIComponent;
  /** Last grouping per study id, so getStudy / instances need no extra endpoint. */
  private readonly grouped = new Map<string, GroupedStudy>();

  readonly studiesLinkedToExam = false;
  readonly canDeleteStudies = false;

  list(q: FileQuery): Observable<FileRecord[]> {
    return this.http.get<FileRecord[]>(this.files, { params: new HttpParams({ fromObject: queryRecord(q) }) });
  }

  upload(i: FileUpload): Observable<FileRecord> {
    const f = new FormData();
    f.append('file', i.file, i.file.name);
    f.append('patientId', i.patientId);
    if (i.examId) f.append('examId', i.examId);
    f.append('kind', i.kind);
    if (i.description) f.append('description', i.description);
    return this.http.post<FileRecord>(this.files, f);
  }

  delete(id: string): Observable<void> { return this.http.delete<void>(`${this.files}/${this.enc(id)}`); }
  contentUrl(id: string): string { return `${this.files}/${this.enc(id)}/content`; }

  private isPatient() { return this.auth.role() === 'Patient'; }

  /** Pages through search (the backend caps pageSize at 100). */
  private fetchRows(patientId: string | undefined): Observable<ScanWire[]> {
    const url = this.isPatient() ? `${this.scans}/my/search` : `${this.scans}/search`;
    const page = (n: number, acc: ScanWire[]): Observable<ScanWire[]> =>
      this.http.get<Paged<ScanWire>>(url, { params: new HttpParams({ fromObject: queryRecord({ patientId: this.isPatient() ? undefined : patientId, page: n, pageSize: PAGE_SIZE }) }) }).pipe(
        switchMap((r) => (n < r.totalPages && n < MAX_PAGES ? page(n + 1, [...acc, ...r.items]) : of([...acc, ...r.items]))));
    return page(1, []);
  }

  private load(patientId: string | undefined): Observable<GroupedStudy[]> {
    return this.fetchRows(patientId).pipe(map((rows) => {
      // one patient per call; with no patientId (Patient role) rows are still all the caller's own
      const byPatient = new Map<string, ScanWire[]>();
      for (const r of rows) (byPatient.get(r.patientId) ?? byPatient.set(r.patientId, []).get(r.patientId)!).push(r);
      const all = [...byPatient.values()].flatMap((rs) => groupScans(rs));
      for (const g of all) this.grouped.set(g.study.id, g);
      return all;
    }));
  }

  /** The backend has no examId on a scan: an exam page shows the patient's studies (documented gap). */
  listStudies(q: { patientId?: string; examId?: string }): Observable<DicomStudy[]> {
    return this.load(q.patientId).pipe(map((g) => g.map((x) => x.study)));
  }

  getStudy(id: string): Observable<DicomStudy> {
    const hit = this.grouped.get(id);
    return hit ? of(hit.study) : throwError(() => ({ status: 404, error: { detail: 'Study not found.' } }));
  }

  /** `POST /radiology-scans/upload` takes ONE file (`multipart`: PatientId + File) and reads the UIDs from the header. */
  uploadStudy(i: DicomUpload): Observable<DicomUploadResult> {
    const failed: DicomUploadResult['failed'] = [];
    return from(i.files).pipe(
      concatMap((file) => {
        const f = new FormData();
        f.append('PatientId', i.patientId);
        f.append('File', file, file.name);
        return this.http.post<ScanWire>(`${this.scans}/upload`, f).pipe(
          map((r) => ({ ok: true as const, row: r })),
          catchError((e) => { failed.push({ name: file.name, message: errorMessage(e, 'The upload failed.') }); return of({ ok: false as const, row: null }); }));
      }),
      toArray(),
      switchMap((res) => {
        const rows = res.filter((r) => r.ok).map((r) => r.row!);
        if (!rows.length) return of<DicomUploadResult>({ studies: [], uploaded: 0, failed });
        const touched = new Set(rows.map((r) => r.studyInstanceUID ?? `ungrouped:${r.patientId}`));
        return this.load(i.patientId).pipe(map((all) => ({
          studies: all.map((g) => g.study).filter((s) => touched.has(s.id)), uploaded: rows.length, failed })));
      }),
    );
  }

  deleteStudy(_id: string): Observable<void> {
    return throwError(() => ({ status: 405, error: { detail: 'Deleting scans is not supported by the server yet.' } }));
  }

  /**
   * Instances are the uploaded files. `renderedUrl` is the raw DICOM download: only an external viewer can show it.
   * `downloadUrl` is expected to start with the API prefix (`/api/...`), so the result stays under `apiBaseUrl`
   * and AuthBlobService / the interceptor still attach the token.
   */
  instances(seriesId: string): Observable<DicomInstanceRef[]> {
    for (const g of this.grouped.values()) {
      const rows = g.instances[seriesId];
      if (rows) return of(rows.map((r, i) => ({ id: r.id, instanceNumber: i + 1, renderedUrl: `${environment.apiBaseUrl.replace(/\/api$/, '')}${r.downloadUrl}` })));
    }
    return of([]);
  }
}
