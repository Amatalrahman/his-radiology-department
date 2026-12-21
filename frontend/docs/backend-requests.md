# Backend requests from the frontend (for Members 1–4 and the backend branch owner)

The frontend does not edit backend files. This is everything it needs, grouped by owner, in the order it unblocks work.
Shapes are in [phase2-contract.md](phase2-contract.md). Paths below are relative to `Backend/HISRadiologyDepartment/`.
The frontend switches each module from mock to real with one word in `frontend/src/environments/environment.ts` (`modes.<module>: 'http'`).

## 0. Phase 1 fixes (patients) — blocks Search, sorting, delete and edit

Found by reading the code at `e0a7c5c`. The API was not run.

1. **Search is not wired to paging, and `GET /patients` ignores `search`.**
   `PatientsController.GetAll` takes only `PagedRequest`; `Search` is a separate `GET /patients/search` that binds `[FromQuery] string search` (required), drops `page/pageSize`, and matches only `FullName` with a case-sensitive `Contains` on PostgreSQL. The frontend sends one request: `GET /patients?search=&page=&pageSize=&sort=`.
   Change:
   ```csharp
   // AppCore/DTOs/RequestDto/Patient/PatientListQuery.cs
   public class PatientListQuery : PagedRequest { public string? Search { get; set; } public string? Sort { get; set; } } // newest|oldest|name

   // PatientsController
   [HttpGet] public async Task<IActionResult> GetAll([FromQuery] PatientListQuery q) => Ok(await _patientService.ListAsync(q));
   // remove [HttpGet("search")] (or keep it as a thin alias)

   // PatientSpecification: add a ctor for the list query
   var s = q.Search?.Trim().ToLower();
   AddCriteria(p => string.IsNullOrEmpty(s) || p.FullName.ToLower().Contains(s) || p.PhoneNumber.Contains(s));
   switch (q.Sort) { case "oldest": AddOrderBy(p => p.CreatedAtUtc); break; case "name": AddOrderBy(p => p.FullName); break;
                     default: AddOrderByDescending(p => p.CreatedAtUtc); break; }   // newest is the default (approved)
   ApplyPaging(q.Page, q.PageSize);
   ```
   Today's `AddOrderBy(p => p.Id)` sorts by Guid, so "newest first" does not hold; paging over a Guid order also shuffles after inserts.
   Contract test (please add): `GET /patients?search=ali&page=1&pageSize=5` returns only matches, `totalCount` counts matches only, and `pageSize=5` returns at most 5.

2. **`PATCH` clears with `""`.** The backend confirmed `""` clears optional fields. `UpdatePatientDto.Email` has `[EmailAddress]`, which rejects `""` with 400. Allow an empty string (custom attribute, or validate in the service), then treat `""` as null for `Email` and `Address`; `null`/omitted still means keep. Return `400` ProblemDetails with `errors.email` for a real bad address (the form shows it under the field).

3. **`DELETE /patients/{id}` must return `409`, not a generic 500, when rows reference the patient.** Catch `DbUpdateException` (FK violation) in `PatientService.DeleteAsync` / the controller and return
   `409` ProblemDetails `{ title: "Patient cannot be deleted", detail: "This patient has linked appointments or imaging exams." }`. Hard delete stays.
   Also use `ProblemDetails` for the other errors instead of `{ message }` (`HandleException`); the frontend reads `title`, `detail`, `message` and `errors`.

4. **List projection: add `hasPhoto`** (`!string.IsNullOrEmpty(PhotoStorageKey)`) to `PatientResponseDto`, so the list shows an avatar without calling `/photo` for 10 patients and getting 404s. The photo endpoint stays `GET /patients/{id}/photo`.

5. **Who may read patients (scoped).** The controller is `[Authorize(Roles = "Administrator , Staff")]`. The frontend now scopes patients by role (rules in phase2-contract.md): Radiologist → patients of exams assigned to them; ReferringPhysician → patients of their referrals, appointments and exams; Patient → themselves.
   - Add `Radiologist` and `ReferringPhysician` to `GET /patients/{id}` (and `GET /patients/{id}/photo`) **only**, and enforce the link server-side: `403` (or `404`) when the doctor has no appointment/exam link to that patient. A Patient may call `GET /patients/{id}` only for their own `patientId`.
   - The doctor list needs no backend change: the frontend builds it from the doctor's own `/appointments` and `/exams` plus `GET /patients/{id}` per linked patient. If you would rather scope `GET /patients` itself for doctors (same rule), the frontend keeps working; it only loses the need for N lookups.
   - `PUT/PATCH/DELETE`, create and the `search` list stay Administrator + Staff.
   - **Temporary dev bypass:** `environment.ts` has `devBypass.unscopedPatientAccess = true` so doctors can still list all patients while `patients` is real but appointments/exams are mock (ids cannot match). It is `false` in `environment.mock.ts` and production (a production build refuses to start otherwise). In that bypass the doctor calls `GET /patients?...`, so the backend needs doctor read access to the list too until M2/M3 are integrated; once they are, set the flag `false` and delete it.

6. **Secrets are committed in `HISRadiologyDepartmentAPI/appsettings.json`** (JWT `SecretKey`, both Postgres passwords, `DefaultPassword`). Move them to user-secrets / environment variables, rotate them, and keep a placeholder in git. The frontend never reads them.

## M1 — Accounts and profiles

- `POST /auth/login` response `user` must include `patientId` (Patient role) and `doctorId` (Radiologist/ReferringPhysician). Add `GET /auth/me` returning the same `user`. Without these ids the frontend cannot scope "my appointments / my exams".
- `POST /auth/register` (patient self-registration; body in the contract) creates the Identity user with role `Patient` **and** the `Patient` row, links them, returns the login response. The frontend flips `modes.registration` to `http` only when this exists.
- `/users` CRUD + `POST /users/{id}/reset-password` (Administrator). Create returns `temporaryPassword` once. `409` when an admin deactivates/demotes themselves or the last administrator.
- `/patients/{id}/profile` (GET returns an empty object with nulls when none exists, PUT upserts) and `/patients/{id}/history` (GET/POST/PUT/DELETE). Role rules in the contract.
- Doctors: the existing doctors endpoints must expose `id` = the `doctorId` used above. Radiologist and ReferringPhysician are both doctors.

## M2 — Appointments and calendar

- Endpoints and bodies exactly as in the contract; server stores UTC and the frontend shows Africa/Cairo.
- Conflicts: `409` ProblemDetails with a readable `detail` for doctor overlap, patient double-booking and outside working hours. The mock uses Sunday–Thursday 09:00–17:00 Cairo; the real rule is yours, exposed through `GET /doctors/{id}/availability` (the UI draws only what it returns).
- Calendar sync must not block or fail the booking: return `201/200` with `calendarSync.status = Failed` and `error`; `POST /appointments/{id}/calendar-sync` retries.
- **Decision still open (M2):** service account vs per-doctor OAuth. It changes nothing in the frontend contract; only `calendarSync.eventUrl` is used (opens in a new tab).
- Visibility: Patient → own; Radiologist/ReferringPhysician → own (`doctorId`); Administrator/Staff → all.
- **No-show recovery.** `POST /appointments/{id}/status` with `{ status: "Scheduled", note }` must be accepted from `NoShow` for `Administrator` and `Staff` only (`403` for everyone else). `400` when `note` is shorter than 3 characters, `409` when the slot is no longer free (same overlap checks as booking). Record the actor, time and note.
- **Appointment status trail.** Return `statusHistory[] = { status, changedAtUtc, changedByName, note }` inside the appointment (booking, every status move, reschedule, cancel, reopen). It is optional for the UI, but without it a No-show shows no context. Also return `doctorId` and `patientId` for the login `user` so the UI can scope the list; an account without `doctorId` sees an explanatory message, not data.
- **Booking is restricted.** `POST /appointments` must refuse `ReferringPhysician` and `Radiologist` with `403` in production. Allowed: `Administrator`, `Staff`, and `Patient` for their own `patientId` only. The UI already hides the button and route for the two doctor roles, but the API is the authority. Doctors keep `GET /appointments` and `GET /appointments/{id}` (own, by `doctorId`) and `POST /appointments/{id}/status`. Staff booking is what creates the first patient-doctor link that patient scoping (§0.5) relies on.

## M3 — Radiology workflow

- **Report authoring is Radiologist-only.** `PUT /exams/{id}/report` and the move to `ReportFinalized` must return `403` for `Administrator`, `Staff`, `ReferringPhysician` and `Patient` in production. The UI no longer offers the report form or Finalize to an Administrator (read-only view only). If the clinic needs an administrator override (for example a radiologist who has left), build it as a separate, explicit action, for example `POST /exams/{id}/report/override`, that requires a reason and writes an audit entry (who, when, why, previous text), and tell the frontend so a button can be added. Until then the Administrator cannot edit or finalize.
- **Appointments are booked with referring physicians only.** `POST /appointments` must answer `400` (field `doctorId`) when the doctor's account role is `Radiologist`. The UI no longer offers radiologists in the booking picker; the server must enforce it. `GET /doctors/{id}/availability` need not change.
- **Patient self-service contact edit.** `PATCH /patients/{id}` must accept a Patient caller **only when `{id}` is their own `patientId`** and **only for `phoneNumber`, `email`, `address`**; any other field in the body (`fullName`, `dateOfBirth`, `gender`) must be ignored or rejected with `400`/`403`, never applied. Same validation as today (phone 7–15 digits, valid email, address ≤ 500). Administrator and Staff keep full PATCH.
- **Never return a draft report to a Patient** (already required) — the Imaging history card also filters on `finalizedAtUtc` as a second line of defence, but the API is the authority.
- **Modalities.** If the backend enum still has `Mammography` or `ImageGuidedProcedure`, remove them or treat them as legacy read-only; the frontend neither sends nor lists them.
- **Doctor `kind`.** Add `kind: "Radiologist" | "ReferringPhysician"` to the doctor DTO (`GET /doctors`, `GET /doctors/{id}`) and return it to every caller, including anonymous: it is the same public classification as the specialty. `role` stays Administrator-only. The UI falls back to the specialty text until `kind` exists, but that is a heuristic. Also: `assignedRadiologistId` on `POST /exams` and on the claim below must refer to a doctor whose account role is `Radiologist` (`400` for a ReferringPhysician).
- **Claim on work.** When a `Radiologist` moves an exam to `InProgress` or `AwaitingReview`, or saves its report, and the exam has no `assignedRadiologistId`, set it to that user's `doctorId` in the same transaction (write the claim into `statusHistory` or the audit log). Staff/Administrator moves never claim. Without this the patient would drop out of the radiologist's Patients list when linking is derived from assignments.
- **Radiologist patient link.** `GET /patients/{id}` and `GET /patients` for a Radiologist must allow every patient with an exam in the radiologist's queue (assigned to them, or unassigned and `CheckedIn` or later) or an appointment with their `doctorId`, i.e. the union of what their `GET /exams` and `GET /appointments` return. A narrower server rule (assigned exams only) would make the UI list patients that then answer `403`/`404`.
- **Exam visibility for Radiologists.** `GET /exams` for a Radiologist must at least return every exam from `InProgress` onward that is assigned to them or unassigned (the UI also shows `CheckedIn`, so the radiologist can start the scan); `Pending` need not be returned. `Administrator` and `Staff` move CheckedIn → InProgress → AwaitingReview, and the Radiologist may too.
- `/exams` list/get/create, `POST /exams/{id}/status` (next status only, role map in the contract, `409` otherwise and when finalizing without a complete report), `PUT /exams/{id}/report` while `AwaitingReview`.
- `statusHistory` is returned inside the exam (status, time, user name, note).
- A Patient never receives an exam without a finalized report; drafts are never returned to a Patient.
- `sourceAppointmentId` links an exam to the appointment it came from (the frontend offers "Request exam" from an appointment).

## M4 — Files, DICOM, dashboard, inquiries

- `/files` (multipart upload, list, content, delete) and `/dicom/studies` (upload, list, get, delete), `/dicom/series/{id}/instances` with `renderedUrl` per slice. Content endpoints require the Bearer token (the frontend fetches them as blobs). Limits: files 25 MB (PDF/PNG/JPG/WebP), DICOM 500 MB. `viewerUrl` is **required** once the real viewer replaces the built-in placeholder (`modes.dicomViewer = 'http'`): an embeddable HTTPS link scoped to that study, usable without a Bearer header (short-lived signed URL), with `frame-ancestors` allowing the app origin. Replacement steps are in phase2-contract.md, "DICOM viewer replacement points".
- `GET /dashboard/stats` (Administrator) as in the contract.
- `POST /inquiries` is anonymous; list/get/`PATCH /inquiries/{id}` for Administrator and Staff. Use `phoneNumber` in the request body (the list returns it as `phone`).
- Inbox scoping: one shared inbox, no per-recipient routing. Contact submissions are never delivered to doctors or patients; only roles holding `inquiries.manage` (Administrator, Staff) can list or read them. The frontend hides the Contact page and links from those roles and sends them to the inbox. If Administrator-only is wanted, remove Staff from the inbox endpoints and from `inquiries.manage` in `core/capabilities.ts`.

## Integration order the frontend suggests

1. §0 patient fixes → switch nothing, `patients` is already `http`.
2. M1 login ids + `/auth/me` → switch `registration`, `users`, `profiles`.
3. M2 → `appointments`. 4. M3 → `exams`. 5. M4 → `files`, `dashboard`, `inquiries`.
Final demo: all modules `http`, `environment.production.ts` already has that.
