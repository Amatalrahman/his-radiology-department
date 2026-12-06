import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { respond } from '../mock/mock-utils';
import { Inquiry, InquiryInput } from '../models';
import { InquiriesService } from './inquiries.service';

@Injectable()
export class MockInquiriesService extends InquiriesService {
  submit(input: InquiryInput): Observable<Inquiry> {
    return respond(() => {
      console.info('[mock] inquiry submitted', input);
      return { id: crypto.randomUUID(), createdAt: new Date().toISOString() };
    }, 500);
  }
}
