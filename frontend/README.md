# Radiology HIS — frontend

Angular app for the Radiology Department HIS (Phase 1). Backend: `Backend/HISRadiologyDepartment` on `main`.

## Run

```bash
npm ci
npm start          # http://localhost:4200
```

By default every data area runs on **in-memory mocks** (`src/environments/environment.ts`), so the app works with no backend.

| Role | Username | Password |
|---|---|---|
| Administrator | `administrator@radiologyhis.org` | `Radiology@1234` |
| Staff | `staff@radiologyhis.org` | `Radiology@1234` |
| Radiologist | `radiologist@radiologyhis.org` | `Radiology@1234` |
| ReferringPhysician | `referringphysician@radiologyhis.org` | `Radiology@1234` |
| Patient | `patient@radiologyhis.org` | `Radiology@1234` |

Mock patients (and their photos) are kept in the browser's `localStorage` (key `his.mock.patients.v2`); clear it to reset the data.

## Switching to the real backend

1. Start the API on `http://localhost:5282` (launch profile `http`).
2. In `src/environments/environment.ts` set the flag for the area you want to `false`:
   `mocks: { auth, patients, doctors, inquiries }`.
3. `npm start`. `proxy.conf.json` forwards `/api` and `/uploads` to the API.

`ng build` (production) always uses the HTTP services (`environment.production.ts`).

## Layout

```
src/app/
  core/        models, roles, abstract services + mock/http implementations, guards, interceptor
  layout/      main layout (top bar, footer, toast)
  features/    home, doctors, contact, auth (login, register), me, patients, errors
  shared/      avatar, confirm dialog, validators
```

API contract: `docs/api-contract.md` (v1.2). Backend to-do list: `docs/requests-for-m2-m3.md`.
