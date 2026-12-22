export interface DicomSeries {
  id: string;
  /** DICOM SeriesInstanceUID. null on legacy records the backend stored without one. */
  seriesInstanceUid: string | null;
  seriesNumber: number;
  description: string;
  modality: string;
  instanceCount: number;
}

/** One imaging study (a set of series). Frames are rendered server-side to images for the viewer. */
export interface DicomStudy {
  id: string;
  /** DICOM StudyInstanceUID. null on legacy records the backend stored without one. */
  studyInstanceUid: string | null;
  patientId: string;
  examId: string | null;
  studyDescription: string;
  studyDateUtc: string | null;
  modality: string;
  series: DicomSeries[];
  /** Optional deep link to an external viewer (OHIF or similar) the backend can provide. */
  viewerUrl: string | null;
  uploadedByName: string;
  uploadedAtUtc: string;
  /** Grouping problems the client found (computed from the UIDs; the backend sends none). */
  warnings?: string[];
}

/** Result of uploading a batch: the studies the files ended up in (a batch can span studies) plus per-file failures. */
export interface DicomUploadResult {
  studies: DicomStudy[];
  uploaded: number;
  failed: { name: string; message: string }[];
}

export interface DicomInstanceRef {
  id: string;
  instanceNumber: number;
  /** GET (authenticated) returning an image/png of the frame. */
  renderedUrl: string;
}

export interface DicomUpload {
  files: File[];
  patientId: string;
  examId: string | null;
}

export const MAX_DICOM_BYTES = 500 * 1024 * 1024;
