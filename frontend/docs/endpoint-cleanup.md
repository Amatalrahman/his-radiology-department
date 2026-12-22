# Frontend endpoint cleanup

The current API has no generic attachment or extended medical profile endpoints. The patient, exam and My profile screens now show DICOM studies through `radiology-scans`; the old document upload/download panel and extended profile form have been removed, together with their HTTP calls and mock-only data models. This does not delete any stored patient or scan data.

Medical history remains available at `patients/{patientId}/history`. Its form and models now use the server's `entryDate`, `title` and nullable `notes` fields. History writes are offered to Administrator, Radiologist and ReferringPhysician. Staff can read history. DICOM upload is offered to Administrator, Staff and Radiologist.

Patients load their record with `GET patients/me` and save contact details with `PATCH patients/me`, followed by a fresh GET. Only phone and address can be edited; email remains managed by clinic staff.

There are also no user administration or dashboard statistics routes. These screens remain available in mock mode only. HTTP mode hides their navigation and guards their routes, and their service implementations fail locally without issuing nonexistent requests. Environment settings are preserved.

Known existing backend differences outside this cleanup: the general patient list endpoint currently ignores search/sort parameters, and clinical roles cannot use the administrative patient detail endpoint. Those require separate API work; removing the old profile form does not expand backend access.
