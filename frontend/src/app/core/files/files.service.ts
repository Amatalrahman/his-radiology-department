import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { DicomInstanceRef, DicomStudy, DicomUpload, FileQuery, FileRecord, FileUpload } from './file.models';

/**
 * Files (/api/files) and DICOM (/api/dicom). Bytes are never public: previews/downloads go through
 * `AuthBlobService`, which fetches with the Bearer token. `contentUrl()` only builds the URL.
 */
@Injectable()
export abstract class FilesService {
  abstract list(q: FileQuery): Observable<FileRecord[]>;
  abstract upload(input: FileUpload): Observable<FileRecord>;
  abstract delete(id: string): Observable<void>;
  /** GET /files/{id}/content (authenticated blob). In mock mode this is a `blob:` / data URL. */
  abstract contentUrl(id: string): string;

  abstract listStudies(q: { patientId?: string; examId?: string }): Observable<DicomStudy[]>;
  abstract getStudy(id: string): Observable<DicomStudy>;
  abstract uploadStudy(input: DicomUpload): Observable<DicomStudy>;
  abstract deleteStudy(id: string): Observable<void>;
  /** GET /dicom/series/{id}/instances */
  abstract instances(seriesId: string): Observable<DicomInstanceRef[]>;
}
