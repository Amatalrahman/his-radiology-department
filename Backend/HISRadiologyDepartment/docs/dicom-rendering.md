# DICOM frame rendering API

These endpoints add PNG previews and ordered series manifests to the existing scan upload/download APIs. Restart the backend after building; no database migration is required. The original DICOM files remain unchanged.

## Endpoints

All requests require the existing Bearer JWT. Administrator, Staff, Radiologist, and ReferringPhysician use:

| Method and route | Response |
|---|---|
| `GET /api/radiology-scans/{id}/frames` | Frame count, dimensions, and a URL template |
| `GET /api/radiology-scans/{id}/frames/{frameIndex}/rendered` | One `image/png` frame |
| `GET /api/radiology-scans/series/{seriesUid}/instances` | Ordered instances with frame counts and rendering URL templates |

Patients use the equivalent `/api/radiology-scans/my/{id}/frames`, `/my/{id}/frames/{frameIndex}/rendered`, and `/my/series/{seriesUid}/instances` routes. Each service call independently checks patient ownership; another patient's scan or series returns 404. Clinical access follows the existing scan download roles.

Frame indexes are **zero-based**. A single-image file has one frame, index 0. A multi-frame file contains more than one frame. A series can contain multiple files, each with its own frames. The API returns a manifest rather than downloading or rendering the entire series in one response.

Example frame metadata:

```json
{
  "scanId": "00000000-0000-0000-0000-000000000001",
  "frameCount": 20,
  "width": 512,
  "height": 512,
  "renderedFrameUrlTemplate": "/api/radiology-scans/00000000-0000-0000-0000-000000000001/frames/{frameIndex}/rendered"
}
```

Replace `{frameIndex}` with 0 through `frameCount - 1`. Patient metadata returns `/my/` URLs automatically.

## Series ordering

The manifest returns `seriesInstanceUid`, `studyInstanceUid`, `patientId`, `ordering`, and `instances`. Each instance has `scanId`, optional `instanceNumber`, `frameCount`, `width`, `height`, `framesUrl`, and `renderedFrameUrlTemplate`.

The ordering is:

1. Project `ImagePositionPatient` onto the slice normal from `ImageOrientationPatient` when every instance has consistent finite geometry.
2. Otherwise, use `InstanceNumber` when every instance has that field.
3. Otherwise, use upload time, with instance number and scan ID as stable tie breakers.

Frames within each file retain their encoded order. Enhanced multi-frame per-frame geometry is not reordered.

Optional query parameters are `patientId` and `studyUid`. If the same series UID matches multiple patient/study groups, the API returns 409 and requires those filters. It never mixes those groups into one manifest. Patient queries remain ownership-scoped regardless of filters.

## Formats and limits

fo-dicom renders the pixels using the stored window/VOI settings and its normal fallback for grayscale data. PNG encoding uses StbImageWriteSharp. Tests cover uncompressed RGB, 8-bit MONOCHROME1/MONOCHROME2, signed 16-bit grayscale, and multiple frames. Compressed transfer syntaxes depend on the installed fo-dicom decoders; unavailable decoders return 415. This change does not install a native codec pack.

Objects without integer Pixel Data, invalid files/metadata, and unsupported pixel formats return 415. Frame indexes outside the file return 400. Missing records/files return 404. Cancellation is checked around file processing and during pixel conversion.

Rendering is limited to 128 MiB per stored file, 16 megapixels per frame, and 100,000 declared frames. Series manifests support up to 2,000 instances. Each frame is processed on demand, and all responses use `Cache-Control: no-store`. There is no public/static image directory.

These are display previews, not original diagnostic pixel data. Additional DICOM overlays are disabled; patient information already burned into the pixels remains visible. Window/level controls, measurements, arbitrary volume reconstruction, and a clinical diagnostic viewer are outside this endpoint's scope.

## Frontend use

1. Get the series manifest, or the frame metadata for an individual scan.
2. Fetch the required rendered frame URL with the authenticated HTTP client and `responseType: 'blob'`.
3. Create an object URL for the PNG and display it in an image element; revoke that URL when replacing the frame or closing the viewer.
4. Load adjacent frames progressively for slice scrolling rather than rendering every frame at once.

An ordinary image URL does not automatically send the Bearer JWT. Use the frontend's authenticated image/blob helper. Prefix the relative `/api/...` URLs with the backend origin when the frontend runs on a separate host.

The existing external-viewer provider is unchanged. Merely setting `dicomViewer: 'http'` still selects the external iframe viewer; the frontend must be wired to these PNG endpoints to use the internal stack viewer instead.
