import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Inquiry, InquiryInput, PagedResult } from '../models';
import { queryRecord } from '../paging';
import { InquiryQuery, InquiryRecord, InquiryUpdate } from './inquiry.models';
import { InquiriesService } from './inquiries.service';

@Injectable()
export class HttpInquiriesService extends InquiriesService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/inquiries`;

  submit(input: InquiryInput): Observable<Inquiry> {
    // phone is optional; the backend names it phoneNumber everywhere
    const body = { fullName: input.fullName, email: input.email, phoneNumber: input.phone, subject: input.subject, message: input.message };
    return this.http.post<{ id: string; createdAtUtc?: string; createdAt?: string }>(this.url, body)
      .pipe(map((r) => ({ id: r.id, createdAt: r.createdAtUtc ?? r.createdAt ?? new Date().toISOString() })));
  }

  list(q: InquiryQuery): Observable<PagedResult<InquiryRecord>> {
    return this.http.get<PagedResult<InquiryRecord>>(this.url, { params: new HttpParams({ fromObject: queryRecord(q) }) });
  }

  get(id: string): Observable<InquiryRecord> {
    return this.http.get<InquiryRecord>(`${this.url}/${encodeURIComponent(id)}`);
  }

  update(id: string, input: InquiryUpdate): Observable<InquiryRecord> {
    return this.http.patch<InquiryRecord>(`${this.url}/${encodeURIComponent(id)}`, input);
  }
}
