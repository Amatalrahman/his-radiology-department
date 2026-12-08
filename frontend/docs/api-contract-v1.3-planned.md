# Hospital Information System (Radiology) — Phase 1 API Contract

**Version 1.3** · Frontend owner: M1 · Backend: M2 (core, DB, seeding, CRUD) and M3 (auth, identity)
Supersedes v1.2 and v1.0. v1.3 only **adds** administrator doctor management (section 3); nothing that was agreed in v1.2 changes. See [section 11](#11-changes-since-v10) for what changed.

---

## 0. Conventions

| Topic | Rule |
|---|---|
| Base URL | `/api`. The Angular dev proxy (`frontend/proxy.conf.json`) forwards `/api` and `/uploads` to `http://localhost:5282` |
| Format | JSON, **camelCase**. Exception: create/update patient use `multipart/form-data` |
| IDs | Every ID is a **Guid string** (`"0192f6a0-…"`). Never integers |
| Dates | `dateOfBirth` = `yyyy-MM-dd`. Timestamps = ISO 8601 UTC |
| Enums | Sent and received as **strings** (`"Male"`, `"Female"`, role names). Backend must register `JsonStringEnumConverter` |
| Auth | `Authorization: Bearer <jwt>` on every endpoint marked "needs token". No/invalid/expired token → `401`. Valid token but role not allowed → `403` |
| Photos | Public static files under `/uploads/...` (an `<img>` tag cannot send a Bearer header) |
| Privacy | There is **no `patientNumber`** anywhere (responses, search, forms, toasts). Patients are found by **name or phone** |
| Dev accounts | `{role in lowercase}@radiologyhis.org` with password `Radiology@1234` (see [section 1](#dev-accounts)) |

### Roles

`Administrator`, `Staff`, `Radiologist`, `ReferringPhysician`, `Patient`

| Capability | Administrator | Staff | Radiologist | ReferringPhysician | Patient |
|---|:-:|:-:|:-:|:-:|:-:|
| List / view patients | ✅ | ✅ | ✅ (read-only) | ✅ (read-only) | ❌ (own record only, via `GET /patients/{patientId}`) |
| Register / edit / delete patients | ✅ | ✅ | ❌ | ❌ | ❌ |
| View doctors, send inquiries | ✅ public | ✅ public | ✅ public | ✅ public | ✅ public |
| **Add / edit / delete doctors, assign an account role** (v1.3) | ✅ | ❌ | ❌ | ❌ | ❌ |
| Landing page after sign-in | `/patients` | `/patients` | `/patients` | `/patients` | `/me` |

### Patient object (returned everywhere)

```json
{
  "id": "0192f6a0-7b1e-7c3a-9d52-4f1e8a6b2c10",
  "fullName": "Omar Hassan",
  "dateOfBirth": "1990-05-14",
  "gender": "Male",
  "phone": "+971501234567",
  "email": "omar@example.com",
  "address": "Al Ain, UAE",
  "photoUrl": "/uploads/patients/3f2a9c1e.jpg",
  "createdAt": "2026-12-04T11:20:00Z",
  "updatedAt": null
}
```

- `gender`: `"Male"` or `"Female"` (required).
- `email`, `address`, `photoUrl`, `updatedAt` can be `null`.
- `photoUrl` is a **relative** path. The frontend uses it directly as `<img src>`, so it survives a refresh. `null` → default avatar.
- `updatedAt` is `null` until the first edit.

**Entity ↔ DTO mapping** (the DTO keeps these names even though the entity differs):

| DTO field | Entity (`Domain.Patients.Patient`) |
|---|---|
| `phone` | `PhoneNumber` |
| `createdAt` / `updatedAt` | `CreatedAtUtc` / `UpdatedAtUtc` |
| `photoUrl` | built from `PhotoStorageKey` (`/uploads/patients/{key}`) |

---

## 1. Auth (M3)

<a id="dev-accounts"></a>
**Dev accounts** (seeded in Development by `AccountsSeeder`, password from `Seeding:DefaultPassword`):

| Username (= email) | Role |
|---|---|
| `administrator@radiologyhis.org` | Administrator |
| `staff@radiologyhis.org` | Staff |
| `radiologist@radiologyhis.org` | Radiologist |
| `referringphysician@radiologyhis.org` | ReferringPhysician |
| `patient@radiologyhis.org` | Patient |

Password for all: `Radiology@1234`. The frontend mocks use exactly these accounts.

### POST `/api/auth/login` (public)

```json
{ "username": "staff@radiologyhis.org", "password": "Radiology@1234" }
```

`200 OK`:
```json
{
  "token": "<jwt>",
  "expiresAt": "2026-12-08T19:20:00Z",
  "user": {
    "id": "0192f6a0-…",
    "username": "staff@radiologyhis.org",
    "fullName": "Staff Account",
    "role": "Staff",
    "patientId": null,
    "doctorId": null
  }
}
```

- `patientId`: set when the account is linked to a `Patient` row (role `Patient`). `doctorId`: set when linked to a `Doctor` row. Both are **optional/nullable**; the frontend works without them until M3 adds them.
- `role` is the single role name.
- Errors: `400` (missing fields), `401` (wrong username/password or inactive account; one generic message: `"Invalid username or password."`).

### POST `/api/auth/register` (public)

Self-registration of a **Patient** account. Creates the `ApplicationUser` (username = email, role `Patient`) **and** a linked `Patient` row (`ApplicationUserId` = the new user id), then signs the user in.

```json
{
  "fullName": "Layla Ahmed",
  "email": "layla@example.com",
  "password": "Str0ng@Pass",
  "dateOfBirth": "1994-02-11",
  "gender": "Female",
  "phone": "+971501234567"
}
```

`201 Created` + body = same shape as the login response (with `user.patientId` filled).

| Field | Rules |
|---|---|
| `fullName` | required, 2–200 chars |
| `email` | required, valid email, max 256; must be unused (it becomes the username) |
| `password` | required, **min 8 chars, with an uppercase letter, a lowercase letter, a digit and a symbol** |
| `dateOfBirth` | required, `yyyy-MM-dd`, not in the future, not before 1900 |
| `gender` | required, `Male` or `Female` |
| `phone` | required, 7–15 digits, optional leading `+`, spaces/dashes allowed |

Errors: `400` validation (section 5), including `errors.email = ["An account with this email already exists."]` for a duplicate. Never reveal more than that.

### GET `/api/auth/me` (needs token)

`200 OK` = the `user` object from the login response (fresh from the database, including `patientId` / `doctorId`). `401` if the token is invalid.

### POST `/api/auth/logout` (needs token)

No body. `204 No Content`. The frontend always clears its session and goes to `/login`, even if this call fails.

---

## 2. Patients (M2)

All endpoints need a token. Writes are limited to `Administrator` and `Staff` (`403` otherwise).

### POST `/api/patients` — register (multipart/form-data)

| Field | Type | Required | Rules |
|---|---|---|---|
| `fullName` | text | yes | 2–200 chars |
| `dateOfBirth` | text `yyyy-MM-dd` | yes | valid date, not in the future, not before 1900 |
| `gender` | text | yes | `Male` or `Female` |
| `phone` | text | yes | 7–15 digits, optional leading `+`, spaces/dashes allowed |
| `email` | text | no | valid email, max 256 |
| `address` | text | no | max 500 |
| `photo` | file | no | `image/jpeg`, `image/png`, `image/webp`; max **2 MB** |

`201 Created` + `Location: /api/patients/{id}` + body = Patient object. The id is a new Guid; `CreatedByUserId` = the caller.

Errors: `400` validation (section 5), `401`, `403`; wrong type or size for `photo` is a `400` with `errors.photo`.

Backend rules:
- Save the file as `wwwroot/uploads/patients/{guid}{ext}` and store the key in `PhotoStorageKey`. Never use the client's file name.
- Validate the type by content-type **and** extension.

### GET `/api/patients?page=1&pageSize=10&search=`

| Query | Default | Rules |
|---|---|---|
| `page` | 1 | ≥ 1 |
| `pageSize` | 10 | 1–50 |
| `search` | empty | optional; matches `fullName` **or** `phone` (contains, case-insensitive). Not the id, not an email |

Sorted by `createdAt` descending. Roles: Administrator, Staff, Radiologist, ReferringPhysician (`403` for Patient).

`200 OK`:
```json
{ "items": [ { /* Patient object */ } ], "page": 1, "pageSize": 10, "totalCount": 37, "totalPages": 4 }
```
Out-of-range `page` returns `200` with an empty `items` array.

### GET `/api/patients/{id}`

`200` = Patient object. `404` if not found. Roles: the four above; a `Patient` may read **only the record whose id equals their own `patientId`** (any other id → `403`).

### PUT `/api/patients/{id}` — edit (multipart/form-data)

Same fields and rules as register. Full update: the frontend always sends all text fields.

| Photo behaviour | How the frontend sends it |
|---|---|
| Keep current photo | no `photo` field, `removePhoto` absent or `false` |
| Replace photo | `photo` = new file (old file is deleted from disk) |
| Remove photo | `removePhoto=true`, no `photo` file |

`200 OK` = updated Patient object (`updatedAt` set). Errors: `400`, `401`, `403`, `404`. `id` can never be changed.

### DELETE `/api/patients/{id}`

`204 No Content`. Order of work: (1) delete the `Patient` row and its photo file, (2) deactivate the linked user (`IsActive = false`). If step 2 fails, **log it and still return `204`**. `404` if the patient does not exist. The confirmation dialog is frontend-only.

---

## 3. Doctors (M2 for the data, M3 for the account and role)

Doctor entity: `Id` (Guid), `FullName` (≤200), `Specialty` (≤200), `Bio` (≤2000), `YearsOfExperience` (int), `PhotoStorageKey` (null), `Email` (null, ≤256), `ApplicationUserId` (Guid, null, unique). The last one lets M3 fill `doctorId` at login. There is no foreign key to the Identity database (separate databases); it is only a Guid.

### GET `/api/doctors` (public)

`200 OK` = array, sorted by `fullName`:
```json
[
  {
    "id": "0192f6a0-…",
    "fullName": "Dr. Amira Haddad",
    "specialty": "Diagnostic Radiology",
    "bio": "Leads general diagnostic imaging…",
    "yearsOfExperience": 14,
    "photoUrl": "/uploads/doctors/ab12.jpg",
    "email": "amira.haddad@radiologyhis.org"
  }
]
```
`photoUrl` and `email` can be `null`. No paging (small list; the frontend filters by name/specialty).

**`role` (new in v1.3):** the doctor's Identity role (`"Administrator"`, `"Staff"`, `"Radiologist"`, `"ReferringPhysician"` or `"Patient"`). It is **only included when the caller is an `Administrator`**; for anonymous and every other role the property must be omitted (or `null`). Reason: it is account information, not public profile information. For a doctor without a linked account, `role` is `null`.

### GET `/api/doctors/{id}` (public)

`200` = one doctor object, `404` if not found.

### Administrator management (new in v1.3)

Used by the pages `/doctors/new` and `/doctors/:id/edit` and by the Delete buttons on `/doctors` and `/doctors/:id`. The UI shows these actions **only** to an `Administrator`; the backend must enforce it (`[Authorize(Roles = Roles.Administrator)]`).

**Request body (POST and PUT), `multipart/form-data`** (same style as patients, so the photo can ride along):

| Field | Type | Rules |
|---|---|---|
| `fullName` | string | required, 2–200 |
| `specialty` | string | required, ≤200 |
| `bio` | string | required, ≤2000 |
| `yearsOfExperience` | int | required, 0–70 |
| `email` | string | required, valid, ≤256, **unique** among doctors. It is also the sign-in username of the doctor's account |
| `role` | string | required, exactly one of the five role names (case-sensitive). Anything else → `400` `errors.role` |
| `photo` | file | optional. JPG / PNG / WEBP, ≤ 2 MB (same rules as patients) |
| `removePhoto` | bool | PUT only. `true` deletes the current photo when no new `photo` is sent |

**POST `/api/doctors`** → `201 Created` with the doctor object (including `role`), `Location: /api/doctors/{id}`.
**PUT `/api/doctors/{id}`** → `200 OK` with the updated doctor object. Full replace of the fields above (the form always sends all of them).
**DELETE `/api/doctors/{id}`** → `204 No Content`. `404` if unknown.

| Status | When |
|---|---|
| `400` | Validation (`errors.fullName`, `errors.email`, `errors.role`, `errors.photo`, …). Duplicate email → `errors.email` = `"A doctor with this email already exists."` |
| `401` | No/invalid/expired token (frontend signs the user out) |
| `403` | Signed in, but not `Administrator` (frontend shows a toast) |
| `404` | `PUT`/`DELETE` on an unknown id |
| `409` | Optional: the change would remove the last active `Administrator`, or an administrator tries to change the role of / delete **their own** account (see below) |

#### Role persistence and the Identity layer (M3, coordinated with M2)

The role is **not** stored in the application database. It lives on the ASP.NET Identity user (Identity DB), so a doctor write touches both databases. There is no foreign key between them; `Doctor.ApplicationUserId` is the only link.

1. **Create** (`POST`): M2 inserts the `Doctor` row; M3 creates (or finds, by email) the Identity user with `UserName = Email`, assigns **exactly the requested role** via `UserManager.AddToRoleAsync`, and M2 stores its id in `Doctor.ApplicationUserId`. Suggested shape: M3 exposes one service method (for example `IIdentityAccountService.CreateOrLinkAsync(email, role)`) that M2's controller calls.
2. **Update** (`PUT`): if `role` differs from the user's current role, M3 removes the old role(s) and adds the new one (one role per user in this project). If the email changed, update the Identity `UserName`/`Email` too.
3. **Delete** (`DELETE`): delete the `Doctor` row first, then **deactivate** the linked Identity user (`IsActive = false`) rather than deleting it, exactly like the patient delete order. Log a failure of step 2 and still return `204`.
4. **Initial password: open question for M2/M3.** The frontend sends **no password**. Options: (a) generate a random temporary password and return it once in a `temporaryPassword` field of the `201` response (the frontend can then display it), (b) send a set-password link by email, (c) create the account locked until a password is set. Until this is decided the frontend shows nothing about passwords; tell M1 which option you pick.
5. **Role `Patient` on a doctor record** is allowed by the UI because it lists all five roles, but such an account has no `Patient` row, so `patientId` is `null` and `/me` will show "no record yet". M3 may reject it with `400 errors.role` if that is not wanted; the frontend already shows server field errors.
6. **Self-protection:** an administrator must not be able to demote or delete their own account, and the last active `Administrator` must never be removed. Return `409` (or `400`) with a `title` the frontend can show.
7. **Token lifetime:** the role is read from the JWT, so a changed role takes effect at the person's next login (or when the token expires). That is acceptable; no refresh mechanism is requested.
8. **Photos:** store under `wwwroot/uploads/doctors/` and expose `photoUrl` as for patients. Replacing or deleting a photo deletes the old file.

---

## 4. Inquiries (M2, contact form)

Inquiry entity: `Id`, `FullName` (≤200), `Email` (≤256), `Phone` (null, ≤20), `Subject` (≤200), `Message` (≤2000), `CreatedAtUtc`.

### POST `/api/inquiries` (public)

```json
{
  "fullName": "Omar Hassan",
  "email": "omar@example.com",
  "phone": "+971501234567",
  "subject": "Question about an MRI appointment",
  "message": "Hello, I would like to know…"
}
```

| Field | Rules |
|---|---|
| `fullName` | required, ≤200 |
| `email` | required, valid, ≤256 |
| `phone` | optional, 7–15 digits like patients |
| `subject` | required, ≤200 |
| `message` | required, 10–2000 chars |

`201 Created` → `{ "id": "…", "createdAt": "…" }`. `400` validation. Listing inquiries (`GET /api/inquiries`, `Administrator`/`Staff`) is optional and **not used by Phase 1**.

---

## 5. Error responses

All errors use the standard ASP.NET `ProblemDetails` shape.

**Validation (`400`)**: field keys are camelCase and match the form field names:
```json
{
  "title": "One or more validation errors occurred.",
  "status": 400,
  "errors": {
    "fullName": ["Full name is required."],
    "gender": ["Gender is required."],
    "photo": ["Only JPG, PNG or WEBP images up to 2 MB are allowed."]
  }
}
```
**Everything else**: `{ "title": "Patient not found.", "status": 404 }`

| Code | Meaning | Frontend reaction |
|---|---|---|
| 400 | Validation failed | Show each message under its field |
| 401 | Missing/expired token, or wrong login | On `/auth/login` and `/auth/register`: show the message. Anywhere else the **interceptor** clears the session and goes to `/login?returnUrl=…` |
| 403 | Signed in, but the role is not allowed | The **interceptor** shows a toast ("You do not have permission to do that.") and the user **stays signed in** |
| 404 | Not found | Message or "not found" state; edit page goes back to the list |
| 500 | Server error | Generic message: "Something went wrong. Try again." |

---

## 6. Endpoint summary

| # | Method | Path | Auth | Roles | Owner |
|---|---|---|---|---|---|
| 1 | POST | `/api/auth/login` | no | — | M3 |
| 2 | POST | `/api/auth/register` | no | — | M3 |
| 3 | GET | `/api/auth/me` | yes | any | M3 |
| 4 | POST | `/api/auth/logout` | yes | any | M3 |
| 5 | GET | `/api/patients` | yes | Admin, Staff, Radiologist, ReferringPhysician | M2 |
| 6 | GET | `/api/patients/{id}` | yes | the four above; Patient = own id only | M2 |
| 7 | POST | `/api/patients` | yes | Admin, Staff | M2 |
| 8 | PUT | `/api/patients/{id}` | yes | Admin, Staff | M2 |
| 9 | DELETE | `/api/patients/{id}` | yes | Admin, Staff | M2 |
| 10 | GET | `/api/doctors` | no (`role` field only for Administrator) | — | M2 |
| 11 | GET | `/api/doctors/{id}` | no (`role` field only for Administrator) | — | M2 |
| 12 | POST | `/api/inquiries` | no | — | M2 |
| 13 | GET | `/uploads/{patients\|doctors}/{file}` | no (static) | — | M2 |
| 14 | POST | `/api/doctors` | yes | Administrator | M2 + M3 (role) |
| 15 | PUT | `/api/doctors/{id}` | yes | Administrator | M2 + M3 (role) |
| 16 | DELETE | `/api/doctors/{id}` | yes | Administrator | M2 + M3 (account) |

Application DB tables (M2): `Patients` (exists), `Doctors`, `Inquiries`. Identity DB: ASP.NET Identity tables (exists).

---

# Frontend page breakdown and navigation flow

## 7. Screens

| Screen | Route | Access | Contains |
|---|---|---|---|
| Home | `/` | public | hero, services, three featured doctors, sign-in / register / contact buttons |
| Doctors | `/doctors` | public | name search, specialty filter, doctor cards. **Administrator also sees** "Add doctor", the account role on each card, and Edit / Delete (Delete asks for confirmation) |
| Doctor profile | `/doctors/:id` | public | photo, specialty, bio, experience, "Contact about …" button. **Administrator also sees** the account role and Edit / Delete |
| Add doctor | `/doctors/new` | Administrator | doctor form with photo picker and an **account role** dropdown (all five roles, default `Radiologist`, a one-line description under it) |
| Edit doctor | `/doctors/:id/edit` | Administrator | same form, pre-filled |
| Contact | `/contact` | public | inquiry form (prefilled subject when opened from a doctor) |
| Login | `/login` | guests only | username, password, error banner, link to register |
| Register | `/register` | guests only | patient account form (name, email, gender, DOB, phone, password + confirm) |
| My profile | `/me` | any signed-in user | account details; for `Patient`: own record. "Coming soon" placeholder for appointments/reports |
| Patients | `/patients` | Admin, Staff, Radiologist, ReferringPhysician | search (name/phone), table (photo, name, gender, DOB, phone), paginator. Admin/Staff also see **Register**, **Edit**, **Delete**; clinical roles see a "Read-only access" badge |
| Patient detail | `/patients/:id` | same four roles | read-only record; Edit button for Admin/Staff |
| Register patient | `/patients/new` | Admin, Staff | patient form |
| Edit patient | `/patients/:id/edit` | Admin, Staff | patient form, pre-filled, current photo shown |
| Access denied | `/forbidden` | anyone | "no permission" message and a link to the user's own area |
| Not found | any unknown URL | anyone | 404 message and link home |

All pages share one layout: top bar (brand, Home / Doctors / Contact, **Patients** for roles that can see it, user name + role + Logout, or Sign in / Register) and a footer. The page and search live in the URL (`/patients?page=2&search=layla`), so refresh and Back keep your place.

## 8. Navigation and access rules

```
 public: /  /doctors  /doctors/:id  /contact  /login  /register          404 for unknown URLs
 signed in: /me (everyone)        /patients… (4 roles, see matrix)
 administrator only: /doctors/new  /doctors/:id/edit   (others → /forbidden, signed out → /login)

 login OK ─► returnUrl (if safe) else  Patient → /me   |   everyone else → /patients
 signed-out user opens a protected URL ─► /login?returnUrl=…
 signed-in user with the wrong role    ─► /forbidden            (RoleGuard)
 signed-in user opens /login or /register ─► their own landing page (GuestGuard)
 401 from the API anywhere (except login/register) ─► session cleared ─► /login?returnUrl=…
 403 from the API ─► toast, user stays where they are
```

- `authGuard` = signed in. `roleGuard` reads `data.roles` on the route and redirects to `/forbidden`. `guestGuard` keeps signed-in users off `/login` and `/register`.
- The guards are a convenience only: **the backend is the real authority** and must enforce the role matrix on every endpoint.
- Sessions live in `sessionStorage` (token + user) and are dropped when the token's `expiresAt` has passed.

## 9. Frontend architecture (for backend owners)

| Piece | Where |
|---|---|
| Abstract services (what components inject) | `core/auth/auth.service.ts`, `core/patients/patients.service.ts`, `core/doctors/doctors.service.ts`, `core/inquiries/inquiries.service.ts` |
| Mock implementations (in memory, role-aware) | `core/*/mock-*.service.ts` |
| HTTP implementations (this contract) | `core/*/http-*.service.ts` |
| Switch | `src/environments/environment.ts` → `mocks: { auth, patients, doctors, inquiries }`. `true` = mock, `false` = HTTP. The production build (`environment.production.ts`) is always HTTP |
| Interceptor | `core/auth/auth.interceptor.ts` (adds the Bearer token to `/api` calls; 401 → sign out; 403 → toast) |
| Dev proxy | `frontend/proxy.conf.json` (`/api`, `/uploads` → `http://localhost:5282`) |

**To switch an area to the real backend:** set its flag to `false` in `environment.ts`, run the API on `http://localhost:5282` (launch profile `http`), run `ng serve`, and click through. No component changes are needed; if one is, tell M1.

## 10. Integration order

1. **M2** fixes/lands the items in `docs/requests-for-m2-m3.md` (Doctors/Inquiries tables, seeds, patient endpoints, static files). **M2 + M3** agree the doctor write endpoints and the role/account hand-over (section 3) before `doctors: false` is flipped for the admin screens.
2. **M3** login works with the seeded accounts → flip `auth: false`.
3. **M2** patients endpoints → flip `patients: false`. Then doctors and inquiries.
4. Full demo script: sign in as `staff@…` → register a patient with a photo → list → refresh (photo stays) → edit → delete (confirm) → logout. Repeat sign-in as `radiologist@…` (read-only) and `patient@…` (goes to `/me`).
5. **M2** exports the final SQL script from the migrations and tests it on an empty database.

## 11. Changes since v1.0

| v1.0 | v1.2 / v1.3 |
|---|---|
| Integer IDs | Guid string IDs everywhere |
| `patientNumber` (`RAD-000012`) | **Removed** (privacy). Search by name and phone |
| One dev user `admin` / `Admin@123`, role `Staff` | Five seeded accounts `{role}@radiologyhis.org` / `Radiology@1234`; `Staff` is its own role |
| `gender` / `updatedAt` missing | `gender` (required, `Male`/`Female`) and `updatedAt` on Patient |
| `fullName` 2–100, `email` ≤100, `address` ≤200 | `fullName` ≤200, `email` ≤256, `address` ≤500 |
| Login only | Added `register`, `me`; `patientId` / `doctorId` optional on the user |
| Any signed-in user could use patients | Role matrix: Admin/Staff write; Radiologist/ReferringPhysician read-only; Patient `/me` |
| 401 only | 401 signs out; 403 shows a toast and keeps the session |
| Patients only | Added Doctors, Inquiries, `/me`, `/forbidden`, 404 |
| Doctors public read-only | v1.3: Administrator can create / edit / delete doctors and assign the account role (`POST/PUT/DELETE /api/doctors`, multipart). `role` is returned to Administrators only |

v1.2 → v1.3 changes **only** the last row above; every v1.2 endpoint, field and rule is unchanged.
