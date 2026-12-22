import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { DicomInstanceRef, DicomStudy, DicomUpload, DicomUploadResult } from './file.models';

/** DICOM studies and rendered frames from the radiology-scans API. */
@Injectable()
export abstract class FilesService {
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
