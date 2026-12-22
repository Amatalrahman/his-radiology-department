import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { PagedResult } from '../models';
import { queryRecord } from '../paging';
import { Exam, ExamCreate, ExamPrice, ExamQuery, ExamReportInput, ExamStatus } from './exam.models';
import { ExamsService } from './exams.service';

@Injectable()
export class HttpExamsService extends ExamsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/exams`;
  private readonly one = (id: string) => `${this.url}/${encodeURIComponent(id)}`;

  list(q: ExamQuery): Observable<PagedResult<Exam>> {
    return this.http.get<PagedResult<Exam>>(this.url, { params: new HttpParams({ fromObject: queryRecord(q) }) });
  }
  get(id: string): Observable<Exam> { return this.http.get<Exam>(this.one(id)); }
  prices(): Observable<ExamPrice[]> { return this.http.get<ExamPrice[]>(`${this.url}/prices`); }
  create(input: ExamCreate): Observable<Exam> { return this.http.post<Exam>(this.url, input); }
  advance(id: string, status: ExamStatus, note: string | null): Observable<Exam> {
    return this.http.post<Exam>(`${this.one(id)}/status`, { status, note });
  }
  saveReport(id: string, input: ExamReportInput): Observable<Exam> {
    return this.http.put<Exam>(`${this.one(id)}/report`, input);
  }
}
