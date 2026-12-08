# Hospital Information System (Radiology) — Phase 1 API contract

**Version 1.5 — updated frontend integration** · Frontend M1; backend M2 (patients, DB) and M3 (auth, identity).

This contract describes the updated frontend and the backend it expects: the previously integrated backend, plus the pagination and Administrator/Staff authorization changes described below. This frontend-only package does not include or modify the backend. The revised backend has not been supplied for verification. It supersedes v1.3 as a description of the running API, not as a cancellation of the earlier product requirements. The original proposed contract is preserved as [v1.3 planned](api-contract-v1.3-planned.md). The endpoints and role matrix in that document are not implemented merely because they were specified. This revision deliberately preserves the earlier exclusions (2.5, 2.7, 3.4, 3.6 and 4 of the backend review).

## 0. Conventions and access

| Topic | Actual rule |
|---|---|
| Base URL | `/api`, same origin from the browser. The Angular development proxy forwards `/api/**` to `http://localhost:5282`. |
| JSON | camelCase; `Gender` responses use string enum values (`Male`, `Female`). |
| Multipart | Patient registration and photo replacement only. Let the browser set the multipart boundary. |
| IDs | Guid strings; new patient IDs are version 7 Guids. No `patientNumber`. |
| Dates | `dateOfBirth`: `yyyy-MM-dd`; real timestamps use UTC. See projection limitations below. |
| Authentication | `Authorization: Bearer <jwt>` for every protected route, including image reads. Missing/invalid token: 401; wrong role: 403. |
| Photos | Private storage. No `/uploads` URL or public static-file mapping. Fetch a blob via the authenticated patient photo endpoint. |
| Paging | `page` defaults to 1; `pageSize` defaults to 10, accepted 1–100. `(page - 1) * pageSize` must fit in an Int32. |
| Ordering | List and search are ordered by `id` ascending. Not sorted by descending registration timestamp. |

### Current role matrix (live mode)

| Capability | Administrator | Staff | Radiologist | ReferringPhysician | Patient |
|---|---|---|---|---|---|
| Login/logout and local account profile | Yes | Yes | Yes | Yes | Yes |
| Patient list, search, detail and photo | Yes | Yes | No | No | No |
| Register/edit patient; replace photo | Yes | Yes | No | No | No |
| Landing page | `/patients` | `/patients` | `/me` | `/me` | `/me` |

Patient self-service, expanded clinical access, deletion, doctor management and inquiries remain planned. Frontend guards do not replace API authorization. This frontend assumes the controller permits both Administrator and Staff for all implemented patient actions. If only POST was opened to Staff, update backend authorization for the other patient operations before using the full Staff workflow.

## 1. Authentication (M3)

### POST `/api/auth/login` (public)

```json
{ "username": "administrator@radiologyhis.org", "password": "<configured development password>" }
```

`200 OK`:

```json
{
  "token": "<jwt>",
  "expiresAt": "2026-12-08T19:20:00Z",
  "user": {
    "id": "0192f6a0-7b1e-7c3a-9d52-4f1e8a6b2c10",
    "username": "administrator@radiologyhis.org",
    "fullName": "Administrator Account",
    "role": "Administrator"
  }
}
```

Both username and password are required. Invalid credentials or an inactive user returns `401` with title `Invalid username or password.` The response contains one role (first Identity role); neither `patientId` nor `doctorId` is returned. The frontend stores the token, user and expiry in sessionStorage and attaches the token to API requests. Expired sessions are rejected on restore; a later API 401 clears the session. The mock session key is distinct from the HTTP session key.

Development seeding creates `{lowercase role}@radiologyhis.org` for each of `Administrator`, `Staff`, `Radiologist`, `ReferringPhysician`, `Patient` with the configured `Seeding:DefaultPassword`. See your private backend settings for the password. Real credentials are not hardcoded into the frontend HTTP flow. The original JWT expiry/identity configuration is unchanged.

### POST `/api/auth/logout` (any authenticated role)

No body. `204 No Content`. The client clears its local session even if the request fails. The server does not revoke the existing JWT (unchanged behavior).

### Not implemented

`POST /api/auth/register` and `GET /api/auth/me` are not available. `/me` shows the account snapshot from login, not a fresh DB read. No own-patient-record lookup is enabled in live mode. The mock self-registration flow is retained for synthetic demos only.

## 2. Patients (M2)

**All endpoints in this section require an Administrator or Staff JWT.**

### Response shapes

Common response fields:

```json
{
  "id": "0192f6a0-7b1e-7c3a-9d52-4f1e8a6b2c10",
  "fullName": "Example Patient",
  "dateOfBirth": "1990-05-14",
  "gender": "Male",
  "phoneNumber": "+201012345678",
  "email": null,
  "address": null
}
```

| Endpoint | Additional fields |
|---|---|
| POST registration (`PatientResponse`) | `photoPath` (string or null; actually a generated storage key, **not** a URL); no timestamp fields. |
| GET list/search (`PatientResponseDto`) | `photoStorageKey: null`, `createdAtUtc: "0001-01-01T00:00:00"`, `updatedAtUtc: null` because the summary projection does not select those fields. These values are not meaningful metadata. |
| GET detail (`PatientResponseDto`) | `photoStorageKey` (generated filename or null), real `createdAtUtc`; `updatedAtUtc: null` because the detail projection does not select it, even if the entity was edited. |

These projection differences are preserved per the earlier review exclusion. The HTTP adapter (`patient-wire.ts`) converts `phoneNumber` to UI `phone`, converts real timestamps to UI `createdAt`/`updatedAt` and normalizes the default timestamp to null. It builds a protected photo route, never uses storage keys as URLs. For the list it attempts one authenticated photo request per displayed patient; 404 displays initials. For details it requests a photo only when a key is present. Object URLs are revoked when the avatar is destroyed or its photo changes.

### POST `/api/patients` — register

Content type: `multipart/form-data`.

| Field | Type | Required | Backend validation |
|---|---|---|---|
| `fullName` | text | yes | 2–200 characters |
| `dateOfBirth` | date text | yes | valid DateOnly, not in the future (UTC) |
| `gender` | text | yes | `Male` or `Female` |
| `phoneNumber` | text | yes | ASP.NET `[Phone]`, max 20 characters |
| `email` | text | no | `[EmailAddress]`, max 256 |
| `address` | text | no | max 500 |
| `photo` | file | no | JPEG/PNG signature, 12 bytes–5 MiB (5,242,880 bytes) |

The Angular form additionally enforces the planned minimum DOB of 1900-01-01 and 7–15 phone digits with optional leading plus/spaces/dashes. These two stricter rules are client-side, not guaranteed by the current backend. Angular additionally checks the selected file's reported MIME type for usability; the backend identifies JPEG/PNG from bytes, not the client name or MIME type. There is no WEBP support. The endpoint limits the entire request to 5 MiB + 64 KiB; host limits may be lower.

`201 Created`, `Location: /api/patients/{id}`, body = common fields plus `photoPath`. `CreatedByUserId` comes from the authenticated user's claim; the client never sends it. The image is optional. Invalid signature or file length within the request limit yields 400 with a `Photo` field error. Excess request size may return 413.

### GET `/api/patients?page=1&pageSize=10`

`200 OK`:

```json
{
  "items": [],
  "page": 1,
  "pageSize": 10,
  "totalCount": 0,
  "totalPages": 0
}
```

`items` contains the list projection described above. Out-of-range valid pages return an empty list; invalid paging returns 400. Both list and search responses must include `page` and backend-calculated `totalPages` (ceiling of totalCount / pageSize, zero if there are no results). Angular uses the returned metadata directly and retains its `page` query parameter in the browser URL.

### GET `/api/patients/search?page=1&pageSize=10&search=example`

Same paged response as GET list. The integration adds optional `search` to `PatientSearchDto`: trimmed case-insensitive substring of `FullName` **or** substring of `PhoneNumber`. Results are filtered in the DB before counting and paging. Existing filters continue to work; they are combined with AND and with the OR search group:

| Optional filter | Type / semantics |
|---|---|
| `id`, `applicationUserId`, `createdByUserId` | Guid equality |
| `fullName`, `email`, `phoneNumber`, `address` | trimmed substring (existing case-sensitive behavior) |
| `dateOfBirth` | DateOnly equality |
| `gender` | enum equality |
| `createdAtFrom`, `createdAtTo` | inclusive DateTime bounds; send UTC ISO 8601 |

The frontend uses this endpoint only when the search box is nonempty; otherwise it uses GET list. Paging and count apply to the same matching filters.

### GET `/api/patients/{id}`

`200 OK`: detail projection. `404` when the patient does not exist. Guid route constraint applies.

### PATCH `/api/patients/{id}` — edit personal details

`application/json`, all fields optional. The Angular form normally sends all text fields, with empty optional email/address as null.

```json
{
  "fullName": "Example Patient",
  "dateOfBirth": "1990-05-14",
  "gender": "Male",
  "phoneNumber": "+201012345678",
  "email": "patient@example.com",
  "address": "Cairo"
}
```

`204 No Content`. Validation matches registration for supplied values; name length, email, phone, address and gender are checked, and future DOB is rejected. Omitted fields and null mean **no change**, including email/address. Thus null cannot clear existing values; the UI explains this. Never send `id`, `photoStorageKey`, `photoPath` or a file. Photo changes go through the separate PUT endpoint. `404` unknown patient; `400` invalid field or future DOB.

The frontend edit sequence is PATCH, optional PUT photo, then GET detail for the result. These are separate requests, **not atomic**. If photo replacement fails after PATCH, the UI explains that details were saved and offers the normal retry path; the original photo remains referenced if its replacement did not commit. If the final GET fails, previously successful writes are not rolled back.

### GET `/api/patients/{id}/photo`

No request body. `200 OK` returns image bytes with `Content-Type: image/jpeg` or `image/png`. `404` if the patient, stored key or file is absent/invalid. Cache is disabled by the backend. The client must send a Bearer token: the Angular shared avatar requests a blob via HttpClient, creates a temporary object URL for `<img>`, and revokes it on cleanup. Do not bind the private route directly to `<img src>` and do not put tokens in query strings.

### PUT `/api/patients/{id}/photo`

`multipart/form-data`: required `photo` file, same validation and total request limit as registration. `204 No Content`; `400` bad photo, `404` unknown patient, possibly `413` oversized request. Generates a new key and updates the patient. The previous file is retained on disk (earlier exclusion 3.4). The client may undo a newly selected photo before submitting, but cannot remove a saved photo without replacing it.

Configure `PatientPhotos:StoragePath` to an absolute, persistent, private directory; default is the process account's local app data. Keep outside the web root. The key is an opaque generated filename, not a client path. Byte signatures are basic validation only; full decoding/re-encoding is not added (earlier exclusion 3.6).

### Not implemented

Full multipart `PUT /api/patients/{id}`, `DELETE /api/patients/{id}`, and removal of a saved photo without replacement are not available. Delete/remove controls are hidden in live mode. The original nullable-field and orphan-file behavior is unchanged.

## 3. Doctors (planned M2/M3)

No Doctor entity, doctor controller or Identity account-role management endpoint exists in this backend. The supplied Angular screens, mock implementations and proposed HTTP services are retained, but `/doctors`, `/doctors/:id`, `/doctors/new` and `/doctors/:id/edit` are guarded and hidden in live mode. See the original v1.3 contract section 3 for the planned fields, role restrictions, account creation/role persistence, initial password decision and photo lifecycle. No new DB tables or role changes were introduced by this integration.

## 4. Inquiries (planned M2)

No Inquiry entity/controller or `POST /api/inquiries` exists. The contact form and its mock service are retained but the route is guarded and hidden in live mode. See v1.3 section 4 for its planned request/response.

## 5. Errors

Validation from `[ApiController]` or `ValidationProblem` uses a ProblemDetails-style body, for example:

```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": { "PhoneNumber": ["The PhoneNumber field is not a valid phone number."], "Photo": ["Only JPEG and PNG are allowed."] }
}
```

The existing manual patient exception mapper instead returns `{ "message": "Patient not found" }` for some 400/404/500 responses. Not all server errors have JSON bodies. The interceptor normalizes `message` to `title`, camel-cases field names (also handles JSON paths), and maps `phoneNumber` to form `phone`.

| HTTP | Meaning / client behavior |
|---|---|
| 400 | Show field validation or message; retain input. |
| 401 | Login shows invalid credentials; protected calls clear session and redirect to login. |
| 403 | Show permission toast; keep session. |
| 404 | Patient detail/edit: not found. Photo: initials instead of an image. |
| 413 | Request exceeds size limit; client shows an error. |
| 500 / network | Generic error or provided safe message. |

Unimplemented frontend service calls for delete/self-registration return a local 501-style error without issuing an unsupported API request. Normal UI prevents them.

## 6. Implemented endpoint summary

| Method | Route | Access | Success |
|---|---|---|---|
| POST | `/api/auth/login` | public | 200 |
| POST | `/api/auth/logout` | any JWT | 204 |
| GET | `/api/patients` | Administrator or Staff | 200 |
| GET | `/api/patients/search` | Administrator or Staff | 200 |
| GET | `/api/patients/{id}` | Administrator or Staff | 200 |
| POST | `/api/patients` | Administrator or Staff | 201 |
| PATCH | `/api/patients/{id}` | Administrator or Staff | 204 |
| GET | `/api/patients/{id}/photo` | Administrator or Staff | 200 (bytes) |
| PUT | `/api/patients/{id}/photo` | Administrator or Staff | 204 |

No DB schema changes. Current application DB table: `Patients`; separate Identity DB: ASP.NET Identity tables. Use the supplied existing migrations.

## 7. Frontend screens and navigation

| Screen | Route | Live access |
|---|---|---|
| Home | `/` | public |
| Login | `/login` | guests |
| My profile | `/me` | any signed-in user; login snapshot |
| Patient list | `/patients` | Administrator or Staff; name/phone search, paging, register, edit |
| Patient detail | `/patients/:id` | Administrator or Staff |
| Register patient | `/patients/new` | Administrator or Staff; optional JPEG/PNG |
| Edit patient | `/patients/:id/edit` | Administrator or Staff; PATCH details and optional PUT photo |
| Access denied | `/forbidden` | public |
| Not found | unknown route | public |
| Doctor screens, contact, self-registration | original routes | mock-only; disabled in live mode |

Guests opening protected pages are redirected to `/login?returnUrl=...`. Wrong role: `/forbidden`. The current role's landing page is `/patients` for Administrator and Staff, `/me` otherwise. The list retains its browser URL search/page values. Existing layout and mock pages are preserved.

## 8. Frontend configuration and architecture

| Piece | Location under `frontend/src/` |
|---|---|
| Shared UI models | `app/core/models.ts` |
| Real patient wire DTOs/mapping | `app/core/patients/patient-wire.ts` |
| HTTP services | `app/core/*/http-*.service.ts` |
| Demo implementations | `app/core/*/mock-*.service.ts` |
| Availability + role restrictions | `app/core/features.ts`, `app/core/feature.guard.ts`, `app/core/roles.ts` |
| Auth + error interceptor | `app/core/auth/auth.interceptor.ts`, `app/core/http-errors.ts` |
| Photo blob display | `app/shared/patient-avatar/` |
| Service selection | `app/core/providers.ts`, `environments/environment*.ts` |

Both development and production default to all HTTP flags (`false`). Missing modules stay disabled rather than showing mock records as real ones. For a separate synthetic demo, set **all four** development flags to `true`. Mixed mock and real modes are rejected to avoid sending synthetic credentials to the real patient API. Demo mode is visibly labeled; do not enter real patient information into mocks, which may persist it in browser storage. Restore flags to false for real integration. Production stays HTTP via file replacement.

This package uses the supplied original Angular 22.3 / TypeScript 6.0 workspace, package lock and proxy. The only package.json change is a standalone contract-test script; an additional test tsconfig and ignore entry support it. The `public/` directory is empty because no public assets were supplied. For a production deployment, serve the Angular build and API through the same origin with `/api/**` proxied to the backend, and route non-API SPA paths to `index.html`. Use HTTPS and do not serve private photo storage as static files.

## 9. Running and verification

See [the project README](../README.md) for commands. Required: .NET 10 SDK, PostgreSQL with both databases, Node ^22.22.3, ^24.15.0 or >=26.0.0 (use the version compatible with all packages in the supplied lockfile) and npm 11.21.3. The backend HTTP launch profile uses port 5282; Angular dev server uses 4200. Development skips HTTPS redirection for the local HTTP proxy; production keeps it enabled.

Smoke test live: sign in with the seeded Administrator and repeat as Staff; register with and without a valid image; list/search/paginate; reload and view the photo; edit text; replace photo; try invalid image/oversize; verify 401 without token and 403 with a Radiologist, ReferringPhysician or Patient token. Log out and try a protected route. Sign in with another seeded role and verify `/me`, not `/patients`. Confirm unavailable buttons are absent and direct routes are guarded. Run `npm run test:contract` for the ten standalone wire and role checks.

## 10. Remaining integration work (original requirements, not implemented)

- M3: self-registration, fresh account `/auth/me`, patient/doctor account links; design and implement expanded patient access rules with M2.
- M2: patient delete and saved-photo removal; consider original proposed patient DTO consolidation only when allowed.
- M2/M3: doctor data and administrator management including Identity role coordination; initial-password workflow remains undecided.
- M2: inquiries persistence and submission.
- Earlier excluded items: nullable-field clearing, orphan-file handling, full image decoding, authentication/security hardening and projection cleanup remain as before.

Do not enable corresponding real frontend features until backend endpoints exist, the contract is revised and integration tests pass.

## 11. Changes from v1.3

| v1.3 proposed | v1.5 expected backend |
|---|---|
| `phone`, `createdAt`, `updatedAt`, `photoUrl` everywhere | `phoneNumber`, `createdAtUtc`, `updatedAtUtc`, separate creation `photoPath` and detail `photoStorageKey`; UI adapter maps them |
| Public `/uploads/patients/...` | Authenticated binary `GET /api/patients/{id}/photo` |
| 2 MB, JPEG/PNG/WEBP, MIME/extension check | 5 MiB, JPEG/PNG byte signatures (minimum 12 bytes) |
| GET list `page` and combined `search`, response `totalPages` | `page`, separate `/search` with OR term, backend-computed `totalPages` |
| Full multipart PUT, remove photo | JSON PATCH + optional multipart PUT photo, no removal |
| Admin/Staff write, clinical reads, Patient own row | Administrator and Staff only; clinical read access and own-patient access remain pending |
| All auth, patient delete, doctor/inquiry endpoints promised | Only implemented endpoints listed in section 6; unsupported modules mock-only |
| All errors camelCase ProblemDetails | Existing server shapes normalized in Angular |

Verification scope: standalone wire and role tests, static source inspection; full Angular build and live backend tests must still be run in the team's environment. The new backend pagination and roles are assumed, not verified against updated backend code.

## 12. Changes from v1.4

- List and search use `page` instead of `pageNumber`.
- `totalPages` is returned by the backend, not computed by the live Angular adapter.
- Staff and Administrator can view, register, edit and replace patient photos in the live frontend; the API must enforce this authorization.
- `phoneNumber` and the split search, PATCH and photo endpoints are unchanged.
- Original Angular 22.3 configuration and lockfile restored.
