import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { DicomInstanceRef, DicomStudy, DicomUpload, DicomUploadResult, FileQuery, FileRecord, FileUpload } from './file.models';

/**
 * Files (/api/files; no backend endpoint yet) and DICOM. DICOM follows the backend's `api/radiology-scans`
 * (one row per uploaded .dcm file); the http service groups those rows Study -> Series by UID. Callers in
 * features go through `DicomAccess`, which adds the PatientAccess / exam scoping the backend does not do yet. Bytes are never public: previews/downloads go through
 * `AuthBlobService`, which fetches with the Bearer token. `contentUrl()` only builds the URL.
 */
@Injectable()
export abstract class FilesService {
  abstract list(q: FileQuery): Observable<FileRecord[]>;
  abstract upload(input: FileUpload): Observable<FileRecord>;
  abstract delete(id: string): Observable<void>;
  /** GET /files/{id}/content (authenticated blob). In mock mode this is a `blob:` / data URL. */
  abstract contentUrl(id: string): string;

  /** true when a study can be linked to an exam (mock). The real backend has no examId on a scan, so http = false. */
  abstract readonly studiesLinkedToExam: boolean;
  /** true when the backend can delete a study. radiology-scans has no DELETE yet, so http = false. */
  abstract readonly canDeleteStudies: boolean;
  abstract listStudies(q: { patientId?: string; examId?: string }): Observable<DicomStudy[]>;
  abstract getStudy(id: string): Observable<DicomStudy>;
  abstract uploadStudy(input: DicomUpload): Observable<DicomUploadResult>;
  abstract deleteStudy(id: string): Observable<void>;
  /** Instances of one series (by its id in the grouped study). */
  abstract instances(seriesId: string, study?: DicomStudy): Observable<DicomInstanceRef[]>;
}
