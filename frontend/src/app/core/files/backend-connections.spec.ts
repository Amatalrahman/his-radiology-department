import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';
import { HttpFilesService } from './http-files.service';
import { DicomStudy } from './file.models';
import { HttpInquiriesService } from '../inquiries/http-inquiries.service';
import { InquiryRecord } from '../inquiries/inquiry.models';
import { renderedFrames } from './dicom-rendering-wire';

describe('DICOM rendering and contact backend connections', () => {
  let http: HttpTestingController;
  let role: string;
  const base = environment.apiBaseUrl;
  const study: DicomStudy = {
    id: '1.2.3', studyInstanceUid: '1.2.3', patientId: 'patient', examId: null, studyDescription: 'CT',
    studyDateUtc: null, modality: 'CT', viewerUrl: null, uploadedByName: '', uploadedAtUtc: '',
    series: [{ id: '1.2.4', seriesInstanceUid: '1.2.4', seriesNumber: 1, description: 'CT', modality: 'CT', instanceCount: 2 }],
  };
  const instance = (id: string, frames: number) => ({ scanId: id, frameCount: frames, width: 512, height: 512, instanceNumber: 1,
    framesUrl: `/api/radiology-scans/${id}/frames`, renderedFrameUrlTemplate: `/api/radiology-scans/${id}/frames/{frameIndex}/rendered` });
  const detail: InquiryRecord = { id: 'inquiry', fullName: 'Patient', email: 'patient@example.com', subject: 'Question', message: 'Please contact me.',
    status: 'Pending', createdAtUtc: '2030-01-01T00:00:00Z', adminResponse: null };

  beforeEach(() => {
    role = 'Staff';
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), HttpFilesService, HttpInquiriesService,
      { provide: AuthService, useValue: { role: () => role } }] });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('preserves manifest ordering and expands every multi-frame image into authenticated PNG URLs', () => {
    let urls: string[] = [];
    TestBed.inject(HttpFilesService).instances('1.2.4', study).subscribe(rows => urls = rows.map(row => row.renderedUrl));
    const request = http.expectOne(r => r.url === `${base}/radiology-scans/series/1.2.4/instances`);
    expect(request.request.params.get('patientId')).toBe('patient'); expect(request.request.params.get('studyUid')).toBe('1.2.3');
    request.flush({ patientId: 'patient', studyInstanceUid: '1.2.3', seriesInstanceUid: '1.2.4', ordering: 'ImagePositionPatient', instances: [instance('scan-b', 2), instance('scan-a', 1)] });
    expect(urls).toEqual([`${base}/radiology-scans/scan-b/frames/0/rendered`, `${base}/radiology-scans/scan-b/frames/1/rendered`, `${base}/radiology-scans/scan-a/frames/0/rendered`]);
    http.expectNone(r => r.url.endsWith('/download'));
  });

  it('uses patient-specific series endpoints and returned patient PNG URLs', () => {
    role = 'Patient'; let url = '';
    TestBed.inject(HttpFilesService).instances('1.2.4', study).subscribe(rows => url = rows[0].renderedUrl);
    const request = http.expectOne(r => r.url === `${base}/radiology-scans/my/series/1.2.4/instances`);
    request.flush({ patientId: 'patient', studyInstanceUid: '1.2.3', seriesInstanceUid: '1.2.4', instances: [{ ...instance('scan', 1), renderedFrameUrlTemplate: '/api/radiology-scans/my/scan/frames/{frameIndex}/rendered' }] });
    expect(url).toBe(`${base}/radiology-scans/my/scan/frames/0/rendered`);
  });

  it('rejects a manifest for another patient and prevents untrusted rendered URLs', () => {
    let status = 0;
    TestBed.inject(HttpFilesService).instances('1.2.4', study).subscribe({ error: error => status = error.status });
    http.expectOne(r => r.url.endsWith('/series/1.2.4/instances')).flush({ patientId: 'other', studyInstanceUid: '1.2.3', seriesInstanceUid: '1.2.4', instances: [] });
    expect(status).toBe(422);
    expect(() => renderedFrames([{ ...instance('scan', 1), renderedFrameUrlTemplate: 'https://example.com/frames/{frameIndex}/rendered' }], base)).toThrow('invalid rendered-frame URL');
    expect(() => renderedFrames([instance('scan', 20001)], base)).toThrow('20,000');
  });

  it('submits only supported Contact Us fields to the anonymous endpoint', () => {
    let id = '';
    TestBed.inject(HttpInquiriesService).submit({ fullName: 'Patient', email: 'patient@example.com', subject: 'Question', message: 'Please contact me.', phone: '1234567890' }).subscribe(result => id = result.id);
    const request = http.expectOne(`${base}/contactmessages`);
    expect(request.request.method).toBe('POST'); expect(request.request.body).not.toHaveProperty('phoneNumber'); expect(request.request.body).not.toHaveProperty('phone');
    request.flush(detail); expect(id).toBe('inquiry');
  });

  it('maps search controls to backend field filters and real status names', () => {
    TestBed.inject(HttpInquiriesService).list({ page: 2, pageSize: 10, search: ' patient ', searchField: 'email', status: 'Pending' }).subscribe();
    const request = http.expectOne(r => r.url === `${base}/contactmessages/search`);
    expect(request.request.params.get('email')).toBe('patient'); expect(request.request.params.get('status')).toBe('Pending');
    expect(request.request.params.has('search')).toBe(false); expect(request.request.params.get('page')).toBe('2');
    request.flush({ items: [], totalCount: 0, page: 2, pageSize: 10, totalPages: 0 });
  });

  it('updates status through the query parameter and reloads the detail after a 204', () => {
    let record: InquiryRecord | undefined;
    TestBed.inject(HttpInquiriesService).update('inquiry', { status: 'Rejected' }).subscribe(value => record = value);
    const update = http.expectOne(`${base}/contactmessages/inquiry/status?status=Rejected`);
    expect(update.request.method).toBe('PATCH'); expect(update.request.body).toBeNull(); update.flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne(`${base}/contactmessages/inquiry`).flush({ ...detail, status: 'Rejected' });
    expect(record?.status).toBe('Rejected');
  });

  it('posts administrator responses as a JSON string and reloads the resolved inquiry', () => {
    let record: InquiryRecord | undefined;
    const response = 'Please ask for "Reception".';
    TestBed.inject(HttpInquiriesService).respond('inquiry', response).subscribe(value => record = value);
    const request = http.expectOne(`${base}/contactmessages/inquiry/respond`);
    expect(request.request.method).toBe('POST'); expect(request.request.headers.get('Content-Type')).toBe('application/json');
    expect(JSON.parse(request.request.body)).toBe(response); request.flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne(`${base}/contactmessages/inquiry`).flush({ ...detail, status: 'Resolved', adminResponse: response });
    expect(record?.adminResponse).toBe(response); expect(record?.status).toBe('Resolved');
  });
});
