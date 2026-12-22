# Rendered DICOM and Contact Us integration

## Backend prerequisite

The contact controller existed, but ContactMessage was not part of the application database model. This integration adds its EF mapping and the `AddContactMessages` migration. Stop the running backend, then from the backend directory run:

```powershell
dotnet ef database update --project Infrastructure --startup-project HISRadiologyDepartmentAPI --context ApplicationDbContext
```

Restart the backend and frontend afterward. The rendered DICOM endpoints themselves need no schema changes.

## DICOM viewer

Use `files: 'http'` and `dicomViewer: 'http'` in the frontend environment. Open a patient's imaging panel, select a study, then open its viewer. HTTP mode now loads the internal PNG stack viewer rather than an external iframe.

- `GET /radiology-scans/series/{seriesUid}/instances?patientId=...&studyUid=...` supplies the ordering and each file's frame count.
- Patient accounts use `/radiology-scans/my/series/{seriesUid}/instances` and receive patient-scoped image URLs.
- Each file's frames are expanded in encoded order, preserving the backend's order across files. Legacy rows missing a Series UID use the individual `/radiology-scans/{id}/frames` metadata endpoint.
- Only the selected PNG is fetched, with the Bearer token. Arrow keys, mouse wheel, slider, zoom, brightness, and contrast controls remain available. Object URLs are revoked when the image changes or the viewer closes.
- Unsupported codecs and image-load failures display an error instead of leaving a blank viewer. There is a 20,000-frame preview limit to prevent oversized manifests from exhausting browser memory.
- Existing patient/exam access checks remain in DicomAccess. Manifest patient/study IDs are checked before image URLs are accepted.

Brightness/contrast operate on PNG previews; they are not DICOM window/level controls or diagnostic measurements. Multi-frame per-frame geometry is not reconstructed into a volume.

## Contact Us and inquiries

Use `inquiries: 'http'`. The public `/contact` form submits `fullName`, `email`, `subject`, and `message` to `POST /api/contactmessages`. Phone collection is hidden because the backend does not store it.

Administrators open **Inquiries** (`/admin/inquiries`). Other roles can submit the public contact form but cannot read or manage the inbox.

- List/search calls `/contactmessages/search` with paging and one selected search field: name, email, subject, or message.
- Opening a row requests `/contactmessages/{id}` because list responses omit the message body and administrator response.
- Status choices match the backend exactly: `Pending`, `Resolved`, and `Rejected`.
- **Save status** sends `PATCH /contactmessages/{id}/status?status=...` and reloads details.
- **Record response** sends a JSON string to `POST /contactmessages/{id}/respond`. The backend stores the response and marks the inquiry Resolved.

Recording an administrator response does not send email. The UI makes that explicit and does not promise automatic email delivery after public submission. Contact the sender separately if needed.

## Verification

```sh
npm run test:contract
npm test -- --watch=false
npm run build
```

Tests cover manifest ordering, multi-frame URLs, patient routes, authenticated progressive image loading, contact payloads, server-side search/status contracts, and JSON-string administrator responses. Backend HTTP coverage verifies anonymous submission, input validation, Administrator-only inbox access, and persisted status/response updates.
