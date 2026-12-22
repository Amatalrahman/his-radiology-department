import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Inquiry, InquiryInput, PagedResult } from '../models';
import { queryRecord } from '../paging';
import { InquiryQuery, InquiryRecord, InquiryUpdate } from './inquiry.models';
import { InquiriesService } from './inquiries.service';

@Injectable()
export class HttpInquiriesService extends InquiriesService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/contactmessages`;

  submit(input: InquiryInput): Observable<Inquiry> {
    const body = { fullName: input.fullName, email: input.email, subject: input.subject, message: input.message };
    return this.http.post<{ id: string; createdAtUtc?: string; createdAt?: string }>(this.url, body)
      .pipe(map((r) => ({ id: r.id, createdAt: r.createdAtUtc ?? r.createdAt ?? new Date().toISOString() })));
  }

  list(q: InquiryQuery): Observable<PagedResult<InquiryRecord>> {
    const params = queryRecord({ page: q.page, pageSize: q.pageSize, status: q.status });
    if (q.search?.trim()) params[q.searchField ?? 'subject'] = q.search.trim();
    return this.http.get<PagedResult<InquiryRecord>>(`${this.url}/search`, { params: new HttpParams({ fromObject: params }) });
  }

  get(id: string): Observable<InquiryRecord> {
    return this.http.get<InquiryRecord>(`${this.url}/${encodeURIComponent(id)}`);
  }

  update(id: string, input: InquiryUpdate): Observable<InquiryRecord> {
    return this.http.patch<void>(`${this.url}/${encodeURIComponent(id)}/status`, null, { params: { status: input.status } })
      .pipe(switchMap(() => this.get(id)));
  }

  respond(id: string, response: string): Observable<InquiryRecord> {
    return this.http.post<void>(`${this.url}/${encodeURIComponent(id)}/respond`, JSON.stringify(response.trim()),
      { headers: { 'Content-Type': 'application/json' } }).pipe(switchMap(() => this.get(id)));
  }
}
