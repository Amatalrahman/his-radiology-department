import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Inquiry, InquiryInput } from '../models';
import { InquiriesService } from './inquiries.service';

@Injectable()
export class HttpInquiriesService extends InquiriesService {
  private readonly http = inject(HttpClient);

  submit(input: InquiryInput): Observable<Inquiry> {
    return this.http.post<Inquiry>(`${environment.apiBaseUrl}/inquiries`, input);
  }
}
