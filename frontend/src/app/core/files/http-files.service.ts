import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { queryRecord } from '../paging';
import { DicomInstanceRef, DicomStudy, DicomUpload, FileQuery, FileRecord, FileUpload } from './file.models';
import { FilesService } from './files.service';

@Injectable()
export class HttpFilesService extends FilesService {
  private readonly http = inject(HttpClient);
  private readonly files = `${environment.apiBaseUrl}/files`;
  private readonly dicom = `${environment.apiBaseUrl}/dicom`;
  private readonly enc = encodeURIComponent;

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

  listStudies(q: { patientId?: string; examId?: string }): Observable<DicomStudy[]> {
    return this.http.get<DicomStudy[]>(`${this.dicom}/studies`, { params: new HttpParams({ fromObject: queryRecord(q) }) });
  }
  getStudy(id: string): Observable<DicomStudy> { return this.http.get<DicomStudy>(`${this.dicom}/studies/${this.enc(id)}`); }

  uploadStudy(i: DicomUpload): Observable<DicomStudy> {
    const f = new FormData();
    for (const file of i.files) f.append('files', file, file.name);
    f.append('patientId', i.patientId);
    if (i.examId) f.append('examId', i.examId);
    return this.http.post<DicomStudy>(`${this.dicom}/studies`, f);
  }

  deleteStudy(id: string): Observable<void> { return this.http.delete<void>(`${this.dicom}/studies/${this.enc(id)}`); }
  instances(seriesId: string): Observable<DicomInstanceRef[]> {
    return this.http.get<DicomInstanceRef[]>(`${this.dicom}/series/${this.enc(seriesId)}/instances`);
  }
}
