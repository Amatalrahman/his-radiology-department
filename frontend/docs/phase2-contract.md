# Phase 2 API contract (what the frontend sends and expects)

Status: **proposed by the frontend (Member 5)**. Neither `api-contract.md` nor `api-contract-v1.3-planned.md` is canonical.
This file is the single list of shapes the Angular code is written against. Each module's `Http*Service`
and the mock service return exactly these shapes, so a backend that matches this document needs no frontend change.
If a shape has to differ, change the backend or tell the frontend owner; the mapping lives in one file per module.

## Conventions

| Topic | Rule |
|---|---|
| Base URL | `environment.apiBaseUrl` (`https://localhost:7277/api`) |
| Auth | `Authorization: Bearer <jwt>` on every call except `POST /auth/login`, `POST /auth/register`, `POST /inquiries` |
| Ids | Guid strings |
| JSON | camelCase, string enums (names below) |
| Dates | `yyyy-MM-dd` for calendar dates, ISO 8601 UTC (`...Z`) for instants. The backend stores UTC; the UI shows `Africa/Cairo` |
| Paging | `?page=1&pageSize=10` (1-based) → `{ items, page, pageSize, totalCount, totalPages }` |
| Files | `multipart/form-data`; downloads are fetched with the Bearer token and shown through blob URLs |
| Errors | ProblemDetails. `400` may carry `errors: { field: [messages] }`. `401` → sign-in page. `403` → "Access denied". `404` → not found. `409` → `title`/`detail` shown to the user as is |

Roles: `Administrator`, `Radiologist`, `ReferringPhysician`, `Patient`, `Staff`. Radiologist and ReferringPhysician are both "doctors", but they are different people with different jobs:

- **Radiologist** = imaging specialist (Diagnostic Radiology, Neuroradiology, Breast Imaging, …). Reads studies, writes reports, is the only kind of doctor that can be **assigned to an exam**.
- **ReferringPhysician** = any non-radiology specialty (Internal Medicine, Orthopedic Surgery, Oncology, Neurology, Pediatrics, …). Requests imaging for their own patients and follows the reports.

A doctor record carries a public **`kind`** (`Radiologist` | `ReferringPhysician`) that every caller receives; the account `role` stays Administrator-only. Where an older API omits `kind`, the UI falls back to `role`, then to the specialty text (`core/doctors/doctor-kind.ts`, pure, tested). *Our doctors* has two tabs, **Referring physicians** and **Radiologists** (counts on the tabs, the specialty filter follows the tab, `?tab=Radiologist` opens the second); the exam "Assign radiologist" picker lists Radiologists only; the **appointment booking picker lists referring physicians only** (radiologists are never bookable; they are assigned to exams); the appointment list filter and calendar select keep two separate groups so older appointments stay filterable.

## Auth and accounts (M1)

`POST /auth/login` → `{ token, expiresAt, user }` where
`user = { id, username, fullName, role, patientId?: string|null, doctorId?: string|null }`.
`patientId` is required for role Patient and `doctorId` for Radiologist/ReferringPhysician. The frontend uses them to
scope screens (own appointments, own exams, "book for myself").

`POST /auth/register` (patient self-registration, only when `environment.modes.registration = 'http'`):
`{ fullName, email, password, dateOfBirth, gender, phoneNumber }` → same body as login (the form checks the confirm-password match; it is not sent).
`GET /auth/me` → `user`. `POST /auth/logout` → 204 (the session is cleared client-side either way).

`GET /users?page&pageSize&search&role&active=true|false` (Administrator) → paged
`{ id, email, fullName, role, isActive, patientId, doctorId, createdAtUtc, lastLoginUtc }`.
`POST /users` `{ fullName, email, role, patientId, doctorId }` → `{ user, temporaryPassword }`.
`PUT /users/{id}` `{ fullName, role, isActive, patientId, doctorId }` → user.
`POST /users/{id}/reset-password` → `{ temporaryPassword }`.
`409` if an administrator tries to deactivate or demote themselves or the last administrator.

## Patients (Phase 1 shapes, fixed)

`GET /patients?search=&page=&pageSize=&sort=newest|oldest|name` (single endpoint; no separate `/patients/search`).
Search is case-insensitive over full name and phone. Default sort is newest first.
List items carry `hasPhoto: boolean`; the photo itself is `GET /patients/{id}/photo` (needs the Bearer token).
`PATCH /patients/{id}`: omitted/null = keep, `""` = clear (email, address). `DELETE /patients/{id}` is a hard delete and returns
`409` with a readable `detail` when appointments or exams reference the patient.

### Who sees which patients (frontend rule; the backend must enforce the same)

| Role | Sees | How the frontend gets it |
|---|---|---|
| Administrator, Staff | all patients | `GET /patients` |
| Radiologist | patients on **every exam in their queue** (assigned to them, or unassigned, from `CheckedIn` onward — the same rule as their exam list). Radiologists have no Appointments module (`appointments.view` excludes them), so appointments contribute nothing and are never fetched for them | linked ids from their own `GET /exams` (already API-scoped), each patient fetched with `GET /patients/{id}`, then filtered, sorted and paged in the browser. Never the full patient list |
| ReferringPhysician | patients of their appointments (`doctorId` = theirs, or created by them) and of exams they requested (`requestedById` = their user id) | the same, from `GET /appointments` and `GET /exams` |
| Patient | only themselves (`patientId` from login or `/me`) | `GET /patients/{patientId}`; `/patients` and other ids go to /forbidden |

**One rule for a Radiologist across Exams, Appointments and Patients.** Identity = one linked `doctorId` (not an unscoped role). *Queue* = exams from `CheckedIn` onward that are assigned to them or unassigned (`inRadiologistQueue`, `core/exams/exam.rules.ts`; the exam list, exam access and the patient link all call this one function). *Patients* = the people on queue exams (plus anyone booked with them, only if an API ever returns appointments for that role), so the Patients list can never be narrower than the Exams list. **Working an exam claims it:** when a Radiologist moves an unassigned exam to In progress / Awaiting review, or saves its report, the exam becomes assigned to them (Staff/Administrator moves never claim). The link cache is refreshed after every exam change, exam request and booking.

| Link | What creates it | Who it matters to |
|---|---|---|
| **PatientAccess** (can open the patient) | derived: exams in queue / requested + appointments (above) | the Patients list, pickers, `patients/:id` guard |
| **Appointment** | `appointment.doctorId` (the doctor booked), or `createdByName` for a ReferringPhysician | Appointments list/calendar are locked to `doctorId`; for a Radiologist it also adds the patient to Patients |
| **Exam** | `assignedRadiologistId` / queue (Radiologist), `requestedById` (ReferringPhysician) | Exams list; a Radiologist's exam rows are the source of their patient set |

`patients/:id` is guarded (`patientAccessGuard`); the list and every patient picker go through one service (`PatientAccess`). Rules live in `core/patient-scope.ts` (pure, covered by the contract tests).
Consequences to know: a doctor cannot find a patient who has no link yet (the first link comes from Administrator or Staff booking the patient with that doctor, or from the patient booking; a ReferringPhysician cannot book, see below); linked lists are limited to 100 patients per user in the UI.
The browser filter is UX, not security: the API must answer `403`/`404` to a doctor asking for an unlinked patient (see backend-requests §0.5).

> **Client checks are not authorization.** `PatientAccess` and `DicomAccess` only decide what the UI offers. The backend must enforce the same rules: `GET /patients/{id}` and `GET /patients` for a Radiologist or ReferringPhysician return only linked patients, and `api/radiology-scans` (list, download, upload) refuse patients the caller is not linked to.

### Imaging modalities

`MRI`, `CT`, `XRay`, `Ultrasound` only. `Mammography` and `Image-guided procedures` are removed everywhere (no `MG` upload mapping either) from the options, fixtures, doctor bios, the home page services and the filters; the contract test fails if either returns. Nothing persisted refers to them (the mock stores were re-keyed).

### Who may book appointments

`appointments.book` is held by Administrator, Staff and Patient (own bookings only). **ReferringPhysician and Radiologist cannot book.** Staff create the appointment, which is also what creates the first patient-doctor link. A ReferringPhysician keeps `appointments.view`, `appointments.manageOwn` and `appointments.status`, so they still see and work the appointments where they are the doctor, and still see only their linked patients.
In the UI: no "Book appointment" button (appointments list, home, My profile) for these roles, and `/appointments/new` goes to `/forbidden` through `capabilityGuard('appointments.book')`. (Appointments a ReferringPhysician created before this rule still count as links in the browser filter; the API only needs `doctorId`.)

## Profiles and history (M1)

**Medical history view (patient page "Medical profile & history" tab, and the Patient's own /me).** Besides the dated history entries it shows two derived, read-only cards built from calls the UI already makes (no new endpoint):
- **Imaging history** (`GET /exams?patientId=`): *finalized* reports only: date finalized, modality and body part, outcome, impression, link to the report. An exam whose status is not `ReportFinalized`, or whose report has no `finalizedAtUtc`, is never described, even to clinicians here; it is only counted ("N more exams not finalized yet"). A Patient never receives a draft from the API either (see Radiology workflow).
- **Visits and activity** (`GET /appointments?patientId=`): the latest 10 as date, status and the neutral label "Appointment with Dr. X". The appointment `reason` is deliberately not shown: it is free text and can read like a diagnosis.

**Patient self-service.** A Patient may edit exactly **Phone, Email and Address** of their own record from /me ("Edit contact details"). Name, date of birth, gender and photo stay read-only (the clinic maintains them). Capability `patients.editOwnContact` = Patient only. Wire: `PATCH /patients/{patientId}` with a body of only `{ phoneNumber, email, address }`; omitted fields mean keep, a blank optional field is sent as `""` (clear). Field errors come back as `400` `{ errors: { phoneNumber|email|address: [...] } }`.

`GET|PUT /patients/{id}/profile` → `{ patientId, bloodType, allergies, chronicConditions, emergencyContactName, emergencyContactPhone, insuranceProvider, insuranceNumber, updatedAtUtc }`
(`bloodType` one of `A+ A- B+ B- AB+ AB- O+ O-` or null; every text field nullable). A patient that has no profile yet returns the object with nulls, not 404.

`GET /patients/{id}/history` → array, newest first, of `{ id, patientId, date, type, title, details, authorName, createdAtUtc, updatedAtUtc }`,
`type` ∈ `Visit | Procedure | Diagnosis | Note`.
`POST /patients/{id}/history` and `PUT /patients/{id}/history/{entryId}` take `{ date, type, title, details }`. `DELETE` → 204.
Who: Administrator, Radiologist and ReferringPhysician write; Staff read; a Patient reads their own record only.

## Inquiries (M4)

`POST /inquiries` (anonymous) `{ fullName, email, phoneNumber, subject, message }` → `{ id, createdAtUtc }`.
`GET /inquiries?page&pageSize&status&search` (Administrator, Staff) → paged
`{ id, fullName, email, phone, subject, message, status, createdAtUtc, updatedAtUtc, internalNote, handledByName }`,
`status` ∈ `New | InProgress | Resolved`.
`PATCH /inquiries/{id}` `{ status, internalNote }` → inquiry.

One shared inbox: every submission lands in the same list, readable by anyone who holds `inquiries.manage` (Administrator, Staff). There is no per-recipient routing, and a `?doctor=` name from the doctor page is only text inside `message`.
Frontend: `/contact` stays public (guests and patients). People who hold `inquiries.manage` do not get the Contact nav link, the home/doctor "Contact" buttons, or the form: `/contact` redirects them to `/admin/inquiries` (`inboxReadersToInboxGuard`, `NavItem.hideWhen`).

## Appointments and calendar (M2)

```
Appointment = { id, patientId, patientName, doctorId, doctorName, startUtc, endUtc,
                status, reason, notes, cancellationReason, calendarSync, createdByName,
                createdAtUtc, updatedAtUtc, statusHistory? }
statusHistory[] = { status, changedAtUtc, changedByName, note }   (optional on the wire; the UI shows it when present)
status       ∈ Scheduled | Confirmed | CheckedIn | Completed | Cancelled | NoShow
calendarSync = { status: NotSynced|Pending|Synced|Failed, provider: "GoogleCalendar", eventId, eventUrl,
                 lastAction: Created|Updated|Removed|null, lastSyncedAtUtc, error }
```

| Call | Body / query | Notes |
|---|---|---|
| `GET /appointments` | `page, pageSize, from, to (UTC instants), doctorId, patientId, status` | Patient sees own only; doctor sees own; Admin/Staff see all. The UI sends the caller's own `doctorId` (doctors) or `patientId` (patients) and shows no doctor picker to them |
| `GET /appointments/{id}` | | |
| `POST /appointments` | `{ patientId, doctorId, startUtc, durationMinutes, reason, notes }` | `409` on overlap, outside working hours, or patient double-booking |
| `POST /appointments/{id}/reschedule` | `{ startUtc, durationMinutes }` | same `409` rules; the appointment is excluded from its own conflict check |
| `POST /appointments/{id}/cancel` | `{ reason }` | `409` once Completed/Cancelled/NoShow |
| `POST /appointments/{id}/status` | `{ status, note? }` | allowed moves below; `note` is the audit reason and is **required** when reopening a No-show |
| `POST /appointments/{id}/calendar-sync` | none | retries a `Failed` sync; returns the appointment |
| `GET /doctors/{id}/availability` | `fromUtc, toUtc, durationMinutes, ignoreAppointmentId?` | `[ { startUtc, endUtc, available } ]` |

Status moves (`/status`): Scheduled → Confirmed | CheckedIn | NoShow; Confirmed → CheckedIn | NoShow; CheckedIn → Completed. Cancelling is its own call and is allowed from Scheduled and Confirmed only; reschedule likewise.

**No-show is recoverable.** `NoShow` releases the slot but is not a dead end: **Administrator and Staff** (`appointments.reopen`) may move `NoShow → Scheduled` with a note of at least 3 characters (`400` without it). The move is checked like a booking: if the slot was taken in the meantime the answer is `409` and the user is told to book a new appointment. Doctors and patients cannot reopen. Marking a No-show asks for confirmation and takes an optional note. Every move (booking, status, reschedule, cancel, reopen) appends to `statusHistory`, which the detail page shows newest first, so a No-show never hides who set it and why. Completed and Cancelled stay final. After reopening, the normal actions (check in, reschedule, cancel) apply again.

**Who sees which appointments in the UI.** Administrator and Staff: everyone, with a doctor filter. Radiologist and ReferringPhysician: only appointments where `doctorId` is their own (no doctor picker; list, calendar and "My appointments" on the profile page). Patient: only their own `patientId` (no doctor picker). An account with no `doctorId`/`patientId` gets an explanation instead of a silent "0 appointments".
The mock assumes working hours Sunday to Thursday 09:00–17:00 Cairo time; the real rule is the backend's, and `availability` is the only place the frontend reads it.
A calendar failure must **not** fail the booking: return `201` with `calendarSync.status = "Failed"` and a readable `error`.

## Radiology workflow (M3)

```
Exam = { id, patientId, patientName, requestedById, requestedByName, assignedRadiologistId, assignedRadiologistName,
         modality, bodyPart, clinicalIndication, priority, sourceAppointmentId, status,
         requestedAtUtc, scheduledAtUtc, report, statusHistory }
modality ∈ MRI | CT | XRay | Ultrasound      priority ∈ Routine | Urgent | Stat
status   ∈ Pending → CheckedIn → InProgress → AwaitingReview → ReportFinalized   (forward only)
report   = { findings, impression, outcome: Normal|Abnormal|Inconclusive,
             followUp: { recommended, recommendation, followUpInDays }, authorName, finalizedAtUtc, updatedAtUtc } | null
statusHistory[] = { status, changedAtUtc, changedByName, note }
```

`GET /exams?page&pageSize&status&modality&priority&patientId&search`, `GET /exams/{id}`,
`POST /exams` `{ patientId, modality, bodyPart, clinicalIndication, priority, sourceAppointmentId, assignedRadiologistId, scheduledAtUtc }`
(ReferringPhysician, Administrator, Staff may request; the requester is the caller).
`GET /exams/prices` → `[ { modality, estimatedPrice, currency } ]` (same roles): estimates from the backend constants in `Domain/Constants/ExamPrices.cs`, shown on the request form and not stored on the exam.
`POST /exams/{id}/status` `{ status, note }`: only the **next** status; `409` otherwise, and `409` when finalizing without a complete report.
Who may move *to*: CheckedIn → Administrator, Staff; InProgress, AwaitingReview → Administrator, Staff, Radiologist; ReportFinalized → **Radiologist only**.
`PUT /exams/{id}/report` `{ findings, impression, outcome, followUp }` (**Radiologist only**) while status is `AwaitingReview`; `409` afterwards. Findings, Impression, Outcome, Save draft and Finalize report are therefore shown only to a Radiologist; the Administrator reads the draft or final report on the exam page with a note that only the radiologist can write it. There is no administrator override in this phase (see backend-requests M3 if one is needed).
Radiologists see exams from `CheckedIn` onward (assigned to them, or unassigned and awaiting pickup), so they can start the scan, see everything that is `InProgress`, and take it to `AwaitingReview`. `Pending` exams stay with Administrator/Staff and the requesting ReferringPhysician.
A draft report (not finalized) is never returned to a Patient; a Patient only sees exams with a finalized report.

## Files and DICOM (M4)

`GET /files?patientId&examId&kind` → `[ { id, patientId, examId, kind, fileName, contentType, sizeBytes, description, uploadedByName, uploadedAtUtc } ]`, `kind` ∈ `Scan | Report | Referral | Other`.
`POST /files` multipart `file, patientId, examId?, kind, description?` (PDF/PNG/JPG/WebP, max 25 MB; `400` otherwise).
`GET /files/{id}/content` → bytes (Bearer). `DELETE /files/{id}` → 204.

### DICOM scans: the real backend contract (`api/radiology-scans`)

Aligned to the backend branch `feat/radiology-scan-upload-and-hospital-communication` (commit `67ba22c`). **One database row is one uploaded `.dcm` file (one instance).** The backend has no study or series resource, no exam link and no delete; the frontend groups the flat rows Study → Series itself (`core/files/dicom-wire.ts`, `groupScans`).

| Call | Roles | Notes |
|---|---|---|
| `POST /radiology-scans/upload` | Administrator, Radiologist, Staff | `multipart/form-data`: `PatientId` (Guid), `File` (one `.dcm`). `201` + `ScanResponseDto`. Frontend sends one request per file. |
| `GET /radiology-scans/search` | Administrator, Radiologist, ReferringPhysician, Staff | query `patientId, modality, uploadedByUserId, uploadedAtFrom, uploadedAtTo, page, pageSize` (1–100). Used for study lists. |
| `GET /radiology-scans/{id}` · `/{id}/download` | same | `download` streams `application/dicom` (no file name). |
| `GET /radiology-scans` | Administrator, Radiologist, Staff | uses `pageNumber`/`pageSize` (not `page`); the frontend does not use it. |
| `GET /radiology-scans/my/search` · `/my/{id}` · `/my/{id}/download` | Patient | rows of the caller's own patient record (`Patient.ApplicationUserId`). |

`PagedResponse<T>`: `{ items, page, pageSize, totalCount, totalPages }`.

`ScanResponseDto` (camelCase JSON; note the **`UID` suffix**, not `Uid`):
```
{ "id": guid, "patientId": guid, "modality": "MRI|CT|XRAY|ULTRASOUND" | null,
  "studyInstanceUID": string | null, "seriesInstanceUID": string | null,
  "uploadedAtUtc": iso, "uploadedByUserId": guid, "downloadUrl": "/api/radiology-scans/{id}/download" }
```
- New uploads always have all three of `modality`, `studyInstanceUID`, `seriesInstanceUID`: the server reads them from the DICOM header and rejects the file with `400` (`The uploaded file is not a valid DICOM file.` / `Study Instance UID is missing.` / `Series Instance UID is missing.` / `DICOM Modality is missing.` / unsupported modality). Only records stored before that rule can have nulls, so the frontend treats nulls as legacy data (warning, not a crash).
- DICOM modality → enum: `MR→MRI, CT→CT, US→ULTRASOUND, CR/DX→XRAY`; anything else, including `MG`, is rejected. The enum travels as its name (`JsonStringEnumConverter`). The frontend shows `XRAY→XRay`, `ULTRASOUND→Ultrasound`. Any other `modality` value in a response (an old enum name, a typo) is shown as "Unsupported" without echoing it, and its series gets a warning; it is never an option (our modalities are MRI, CT, XRay, Ultrasound).
- `downloadUrl` is relative to the host (it already starts with `/api`). Bytes need the Bearer token (blob fetch).

**Frontend model (TypeScript).** `DicomStudy.studyInstanceUid` / `DicomSeries.seriesInstanceUid` (`string | null`) are mapped explicitly from `studyInstanceUID` / `seriesInstanceUID`; `id` of a study is its StudyInstanceUID and `id` of a series is its SeriesInstanceUID (an `ungrouped:` / `ungrouped-series:` id when the UID is missing).

**Grouping rules (pure, tested):**
- Rows are grouped by `studyInstanceUID`, then `seriesInstanceUID`; instance count = number of rows in the series.
- No Study UID → one "Images without a Study UID" bucket per patient; Study UID but no Series UID → an "No series UID" series in that study. Both show a warning and are never merged into a real study.
- A Series UID under two studies, or a series mixing modalities, is shown as an inconsistency warning.
- **2D-only:** a series with one slice or no Series UID is a "2D-only preview" (no slider, MPR not available). MPR needs ≥ 3 slices and a Series UID; the built-in mock viewer is a slice stack only, so even then its note says MPR needs the external viewer.

**UI.** After an upload the panel shows "Upload grouped into N studies, M series, K images" with one line per series (images, 2D-only) and any rejected files with the backend's message; the list header repeats the totals, each study lists its series and warnings. Both viewers have a Series selector (`#n description · modality · count images`); the external viewer passes `StudyInstanceUIDs` and `initialSeriesInstanceUID` (OHIF query names) onto `viewerUrl` only when the UIDs exist.

**Gaps the frontend works around** (all in backend-requests.md): no exam link (an exam page lists the patient's studies and says so in `http` mode), no delete (Delete is hidden in `http` mode), no rendered slices (only the raw DICOM download, so `http` mode needs the external viewer), no `viewerUrl`.

**Mock mode (`files: 'mock'`).** The mock reads the real header of each uploaded `.dcm` (`readDicomHeader`) and answers with the same rules and messages as the backend, groups files into studies by UID, and keeps a seeded multi-series study (Axial 24, Sagittal 8, single-slice Localizer) plus a legacy record without UIDs. Store key `his.mock.dicom.v2`.

**Scoping.** All Study/Series lists, viewer launches, series loads and uploads go through `core/files/dicom-access.service.ts` (`DicomAccess`), which requires `PatientAccess.canOpen(patientId)` and, when the study hangs off an exam, that the user can read that exam (queue rule). A study or series id on its own never opens anything: a series is only loaded through its own study, which is re-checked first. This is client-side only until the backend does the same (backend-requests.md).

### Retired draft (pre-audit assumption, not implemented by the backend)

`/dicom/studies`, `/dicom/series/{id}/instances` and `renderedUrl` were the earlier assumption. They are no longer called in `http` mode; `FilesService.instances()` is kept as the seam the built-in viewer uses, and `renderedUrl` is only produced by the mock.

### DICOM viewer replacement points

The panel never names a viewer; it renders `<app-study-viewer>`, which asks the `DICOM_VIEWER` provider (`core/files/dicom-viewer.provider.ts`) for a component. `modes.dicomViewer` chooses it:

| Mode | Viewer | Meaning |
|---|---|---|
| `mock` (dev, `-c mock`) | `features/files/viewers/mock/` | built-in placeholder stack viewer: slice scroll, zoom, brightness/contrast on `renderedUrl` images |
| `http` (production) | `features/files/viewers/external/` | the real viewer, embedded from `study.viewerUrl` in an iframe, plus "Open in new tab" |
| `off` | none | the "View" button is hidden |

To integrate the real viewer: (1) backend returns a `viewerUrl` (today the scan DTO has none, see backend-requests.md); (2) set `modes.dicomViewer: 'http'`; (3) delete `features/files/viewers/mock/`, the `'mock'` branch of `dicomViewerProvider()` in `core/providers.ts`, and the `MockFilesService` synthetic frames when `files` goes `http`. Nothing else references the mock viewer.
A replacement viewer component must be standalone, take one required input `study: DicomStudy`, and size itself with `var(--preview-h)` so the full-screen modal enlarges it.
Constraints on `viewerUrl`: embeddable (no `X-Frame-Options: DENY`; `Content-Security-Policy: frame-ancestors` allows the app origin), usable without a Bearer header (short-lived signed link, scoped to that study), and HTTPS in production. A viewer that cannot be framed still works through "Open in new tab".
`modes.dicomViewer = 'mock'` with `files: 'http'` shows no real pixels: the backend only serves raw DICOM, which the built-in viewer cannot decode. Use `'http'` (external viewer) with real files.
Access: same rule as the owning patient/exam. A Patient reads their own files only.

## Dashboard (M4, Administrator)

There is no single stats route. `HttpDashboardService` builds the object below from the `count` endpoints listed in [endpoint-cleanup.md](endpoint-cleanup.md); `pendingExams` is the number of exams in progress:
```
{ totals: { patients, doctors, appointmentsToday, pendingExams, openInquiries },
  appointmentsByStatus: [ { key, count } ], completedVisitsByMonth: [ { key: "2026-11", count } ],
  examsByStatus: [ { key, count } ], examsByModality: [ { key, count } ], generatedAtUtc }
```
The API omits statuses and modalities without records; the service fills them in as 0.

## Per-module modes (frontend switch)

`src/environments/*.ts` → `modes: { auth, registration, patients, doctors, inquiries, users, profiles, appointments, exams, files, dashboard }`,
each `'mock' | 'http' | 'off'`. `'off'` hides the module's routes and navigation. With `auth: 'mock'` no module may be `'http'` (a mock token is not a real JWT).
`dicomViewer` is a seventh switch beside the data modules (see above). `devBypass.unscopedPatientAccess` (also in the environment files) is a temporary flag: `true` = doctors see all patients, as before the scoping rule. It is `true` only in `environment.ts` (real patients with mock appointments/exams, where linked ids cannot match) and `false` in `environment.mock.ts` and production; a production build throws at startup if any `devBypass` flag is true.
`ng serve -c mock` runs everything on mock data; `ng build -c production` is all `http` (the final demo has no mocks).
Switching one module to the real API = change one word in `environment.ts`.

## UI housekeeping (frontend only)

- **No background video.** The earlier optional video slot (`backgroundVideo*` in `core/images.ts`, `<video>` in the shell) was removed; the shell uses the static background.
- **Modality photos** are optional. `MODALITY_IMAGES` in `core/images.ts` defaults to `''` (SVG stand-in, no network request). To use photos, add `modality-xray.jpg`, `modality-ct.jpg`, `modality-mri.jpg`, `modality-ultrasound.jpg` (about 240x210) to `public/img/` and set the paths. Only the hero uses a real file today (`/img/hero-mri.jpg`).
- **Form fields** all carry `name` (and `aria-label` where there is no visible label), so browsers stop reporting unlabeled fields. The favicon is an inline SVG data URI, so there is no `/favicon.ico` request.
- **Single helpers:** errors go through `core/http-errors.ts` (`errorMessage`), status text through `humanize`, DICOM grouping/UID handling through `core/files/dicom-wire.ts`, doctor kind through `core/doctors/doctor-kind.ts`, dates through the Cairo pipe.
- **Optional fields:** a study without `viewerUrl`, `examId` or series metadata is shown at patient level and the external viewer explains what is missing instead of rendering a blank frame.
