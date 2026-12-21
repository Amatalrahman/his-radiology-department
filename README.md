

## Phase 2 (frontend)

Every module has an abstract service with a mock and an HTTP implementation, chosen per module in `frontend/src/environments/environment.ts`
(`modes.<module>`: `'mock' | 'http' | 'off'`). Run everything on synthetic data with `npm run start -- -c mock` (`ng serve -c mock`);
`ng build -c production` is all `http`. API shapes: `frontend/docs/phase2-contract.md`. What the backend owes the frontend: `frontend/docs/backend-requests.md`.
`modes.dicomViewer` picks the DICOM viewer (`mock` placeholder / `http` real / `off`); `devBypass.unscopedPatientAccess` is a temporary dev-only flag (must be false in production). Doctors only see patients linked to their exams, referrals and appointments.
Tests: `npm run test:contract` (wire shapes, capability matrix, Cairo time, exam/appointment rules) and `npm test`.
