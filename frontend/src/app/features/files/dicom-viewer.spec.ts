import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { DicomAccess } from '../../core/files/dicom-access.service';
import { AuthBlobService } from '../../core/blob/auth-blob.service';
import { DicomStudy } from '../../core/files/file.models';
import { DicomViewer } from './dicom-viewer';

describe('Server-rendered DICOM viewer', () => {
  it('keeps server frame order and navigates progressively through authenticated images', () => {
    const images = { isApiUrl: () => true, objectUrl: vi.fn((path: string) => of(`blob:${path}`)) };
    const frames = [
      { id: 'b:0', instanceNumber: 1, renderedUrl: '/api/radiology-scans/b/frames/0/rendered' },
      { id: 'b:1', instanceNumber: 2, renderedUrl: '/api/radiology-scans/b/frames/1/rendered' },
    ];
    const access = { instances: vi.fn(() => of(frames)) };
    const study = { id: 'study', patientId: 'patient', examId: null, studyDescription: 'CT study', series: [{ id: 'series', seriesNumber: 1, description: 'CT', instanceCount: 1 }], viewerUrl: null } as DicomStudy;
    TestBed.configureTestingModule({ imports: [DicomViewer], providers: [{ provide: DicomAccess, useValue: access }, { provide: AuthBlobService, useValue: images }] });
    const fixture = TestBed.createComponent(DicomViewer); fixture.componentRef.setInput('study', study); fixture.detectChanges();
    expect(access.instances).toHaveBeenCalledWith(study, 'series'); expect(images.objectUrl).toHaveBeenCalledWith(frames[0].renderedUrl);
    expect(images.objectUrl).not.toHaveBeenCalledWith(frames[1].renderedUrl);
    (fixture.nativeElement.querySelector('[aria-label="Next slice"]') as HTMLButtonElement).click(); fixture.detectChanges();
    expect(images.objectUrl).toHaveBeenCalledWith(frames[1].renderedUrl);
    fixture.destroy();
  });
});
