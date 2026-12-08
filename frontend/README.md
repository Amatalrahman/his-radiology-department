# Radiology HIS — frontend

Angular app for the Radiology Department HIS (Phase 1). Backend: `Backend/HISRadiologyDepartment` on `main`.

## Run

```bash
npm ci
npm start          # http://localhost:4200
```

By default all data areas use HTTP (`src/environments/environment.ts`). Login/logout and the implemented patient endpoints are connected; unimplemented features are disabled in live mode. For a separate synthetic demo without a backend, set all four mock flags to true. Never enter real patient data in mock mode.

| Role | Username | Password |
|---|---|---|
| Administrator | `administrator@radiologyhis.org` | `Radiology@1234` |
| Staff | `staff@radiologyhis.org` | `Radiology@1234` |
| Radiologist | `radiologist@radiologyhis.org` | `Radiology@1234` |
| ReferringPhysician | `referringphysician@radiologyhis.org` | `Radiology@1234` |
| Patient | `patient@radiologyhis.org` | `Radiology@1234` |

Only in the synthetic demo, mock patients (and their photos) are kept in the browser's `localStorage` (key `his.mock.patients.v2`); clear it to reset the data.

## Backend requirements (contract v1.5)

1. Start the previously integrated .NET API on `http://localhost:5282` (launch profile `http`), including its separate patient search endpoint and authenticated photo endpoints.
2. Apply the backend pagination changes: `PagedRequest.Page`, `PagedResponse.Page`, and backend-calculated `PagedResponse.TotalPages`. Update controller, service and specification references. List and search must accept `page` and return `page`, `pageSize`, `totalCount`, `totalPages` and `items`.
3. Allow `Administrator` and `Staff` on all implemented patient controller actions (controller-level `[Authorize(Roles = Roles.Administrator + "," + Roles.Staff)]`). The frontend assumes both roles can list, view, search, create, update and retrieve/replace photos. If Staff is only authorized for POST, the other Staff calls will correctly receive 403.
4. Keep all four flags false for real integration. `npm start` uses the original proxy configuration to forward `/api` and `/uploads` to port 5282. Patient photos use `/api/patients/{id}/photo`, not public uploads.

`phoneNumber` is unchanged on the wire. The UI still uses its existing `phone` model. Delete, remove-photo, self-registration, doctors and inquiries remain disabled in live mode. Production always uses HTTP services.

## Toolchain and verification

Uses your supplied Angular 22.3 workspace, TypeScript 6.0, npm lockfile and proxy. Use a supported Node version (for example Node 24.15.0 or later in the 24.x line) and your configured npm 11.21.3. No dependency versions were changed. Only a contract-test script and supporting tsconfig/ignore entry were added. The `public/` directory is included empty because no original public assets were provided.

```bash
npm ci
npm run test:contract
npm run build
npm start
```

The standalone contract suite tests pagination mapping, multipart/PATCH fields, private photo URLs and live/mock role helpers. Full Angular build and browser integration still need to be verified with the supplied toolchain and updated backend. No backend files are included.

## Layout

```
src/app/
  core/        models, roles, abstract services + mock/http implementations, guards, interceptor
  layout/      main layout (top bar, footer, toast)
  features/    home, doctors, contact, auth (login, register), me, patients, errors
  shared/      avatar, confirm dialog, validators
```

API contract: `docs/api-contract.md` (v1.5). Previous planned requirements: `docs/api-contract-v1.3-planned.md`.
