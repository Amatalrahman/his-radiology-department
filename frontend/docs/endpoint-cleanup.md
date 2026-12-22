# Frontend endpoint cleanup

The current API has no generic attachment or extended medical profile endpoints. The patient, exam and My profile screens now show DICOM studies through `radiology-scans`; the old document upload/download panel and extended profile form have been removed, together with their HTTP calls and mock-only data models. This does not delete any stored patient or scan data.

Medical history remains available at `patients/{patientId}/history`. Its form and models now use the server's `entryDate`, `title` and nullable `notes` fields. History writes are offered to Administrator, Radiologist and ReferringPhysician. Staff can read history. DICOM upload is offered to Administrator, Staff and Radiologist.

Patients load their record with `GET patients/me` and save contact details with `PATCH patients/me`, followed by a fresh GET. Only phone and address can be edited; email remains managed by clinic staff.

User administration uses `users` as described in [phase2-contract.md](phase2-contract.md), except that the server does not record `lastLoginUtc` yet, so "Last sign-in" stays empty. There is no single `dashboard/stats` route: the dashboard combines `patients/count`, `doctors/count`, `exams/count` (in progress), `exams/count/status`, `exams/count/modality`, `appointments/count/status`, `appointments/count/date` and the pending total from `contactmessages/search`. All of these are Administrator only. `appointments/count/date` takes Cairo calendar dates (both included); the other `from`/`to` filters are UTC instants (end excluded).

Known existing backend differences outside this cleanup: the general patient list endpoint currently ignores search/sort parameters, and clinical roles cannot use the administrative patient detail endpoint. Those require separate API work; removing the old profile form does not expand backend access.
