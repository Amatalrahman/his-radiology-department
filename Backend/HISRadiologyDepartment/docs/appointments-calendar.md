# Appointments and Google Calendar

This module implements Member 2's backend. Appointment validation uses repository queries in AppCore, followed by one normal `SaveChangesAsync()`. There are no booking row locks, explicit booking transactions, or database overlap constraints. Simultaneous requests can still pass the same availability check before either saves.

## Database upgrade

The application database is `ApplicationDbContext`; the Identity database is unchanged.

From this backend directory:

```powershell
dotnet ef database update --project Infrastructure --startup-project HISRadiologyDepartmentAPI --context ApplicationDbContext
```

EF Core uses the API project's existing dependency injection and configuration. It reads `ConnectionStrings:DefaultConnection` from the API configuration, which can be overridden with `ConnectionStrings__DefaultConnection` in the environment.

The new migration adds appointment fields, history, schedules, Google connections, and the calendar outbox. Existing appointments become `Scheduled`, receive a 30-minute end time, and retain their IDs and examination links. Their unknown creator stays null; history identifies the import as a system action. The backend does not automatically apply migrations at startup.

## Configuration and first booking

`Appointments:SlotDurationMinutes` defaults to `30`, and `Appointments:TimeZoneId` defaults to `Africa/Cairo`. Appointment instants are stored and returned in UTC. Supply timestamp offsets in API requests. Working hours use local `HH:mm:ss` times and weekday names. Windows and Linux are supported through .NET time-zone lookup.

1. Create a patient and a doctor through the existing APIs. The doctor must link to a `ReferringPhysician` Identity account; radiologists continue to work through examinations.
2. As Administrator or Staff, configure `PUT /api/doctors/{doctorId}/working-hours`:

   ```json
   {
     "hours": [
       { "dayOfWeek": "Monday", "startLocal": "09:00:00", "endLocal": "17:00:00" },
       { "dayOfWeek": "Tuesday", "startLocal": "09:00:00", "endLocal": "17:00:00" }
     ]
   }
   ```

3. Query `GET /api/doctors/{doctorId}/availability?fromUtc=2030-01-07T07:00:00Z&toUtc=2030-01-07T15:00:00Z&durationMinutes=30`.
4. Submit `POST /api/appointments` with `patientId`, `doctorId`, `startUtc`, `durationMinutes`, `reason`, and optional `notes`.

No hours means no bookable slots. Booking requires a future start aligned to the beginning of a configured working window, in increments of the configured duration. Windows cannot overlap or cross midnight; split overnight hours into separate days. Nonexistent and ambiguous Cairo wall times are not offered. Changing the configured duration does not rewrite stored appointments.

Availability accepts up to 14 days and returns `{ startUtc, endUtc, available }[]`. It reflects the doctor's hours, time off, and appointments; the booking service separately checks the patient's appointments. `ignoreAppointmentId` is allowed only for a visible appointment assigned to that doctor.

Weekly-hours replacement rejects changes that would invalidate an existing upcoming appointment. Time off is managed with `GET/POST /api/doctors/{doctorId}/time-off` and `DELETE /api/doctors/{doctorId}/time-off/{id}`. POST accepts `startUtc`, `endUtc`, and optional `reason`; it rejects appointment overlaps.

## API and authorization

| Route | Behavior |
|---|---|
| `GET /api/appointments` | Paged list, ordered by start and ID |
| `GET /api/appointments/{id}` | Appointment details, history, and sync state |
| `POST /api/appointments` | Book, returning `201` and `Location` |
| `POST /api/appointments/{id}/reschedule` | `{ startUtc, durationMinutes }`; doctor/patient stay unchanged |
| `POST /api/appointments/{id}/cancel` | `{ reason }`; preserves the record |
| `POST /api/appointments/{id}/status` | `{ status, note? }` |
| `POST /api/appointments/{id}/calendar-sync` | Queue a retry and return the current appointment |

List query parameters: `page` (default 1), `pageSize` (default 10, maximum 100), `from` (inclusive), `to` (exclusive), `doctorId`, `patientId`, and `status`. The date filters apply to the appointment start. Responses use the frontend's camelCase appointment model and string enums.

| Caller | Permissions |
|---|---|
| Administrator / Staff | Read/manage all appointments, change statuses, configure availability, retry calendar sync |
| Patient | Read/book their own appointments; reschedule/cancel their own future Scheduled/Confirmed appointments |
| ReferringPhysician / Radiologist | Read their assigned appointments; connect/disconnect their own Google account |

Ownership comes from the authenticated user's linked patient/doctor record. Supplying another ID or list filter cannot expand access. Slot responses never include patient identities. Working-hours management and time-off details require Administrator/Staff.

Bookings are accepted immediately as `Scheduled`. `Confirmed` is optional. Allowed moves:

- `Scheduled` → `Confirmed`, `CheckedIn`, `NoShow`, or cancellation.
- `Confirmed` → `CheckedIn`, `NoShow`, or cancellation.
- `CheckedIn` → `Completed`.
- `NoShow` → `Scheduled`, Administrator/Staff only, with a note of at least three characters and another conflict check.
- `Completed` and `Cancelled` are terminal.

Check-in requires the start time to have arrived; no-show requires the end time to have passed. Cancellation/rescheduling require a future Scheduled/Confirmed appointment. Cancellation requires a reason. Cancelled and NoShow records do not block slots; adjacent intervals are allowed. Examination workflows are unchanged by appointment edits.

Validation errors use `400 ValidationProblemDetails`; inaccessible actions use `403`; missing records use `404`; scheduling/workflow conflicts use `409`. Reason is required and limited to 300 characters; notes to 1000; cancellation/status/time-off notes to 500. History records booking, status changes, cancellation, and rescheduling.

## Google Cloud setup

Google integration is disabled by default. Booking and schedule APIs work without Google credentials.

1. In a Google Cloud project, enable the Google Calendar API.
2. Configure an OAuth consent screen. For a testing project, add the participating doctors as test users. Google's testing-mode refresh-token restrictions apply; use an appropriate publishing configuration for longer-lived use.
3. Create a **Web application** OAuth client. Register the exact callback, such as `https://localhost:7277/api/integrations/google-calendar/callback`.
4. Configure the following through environment variables or .NET user secrets, not tracked configuration:

   ```text
   GoogleCalendar__Enabled=true
   GoogleCalendar__ClientId=<OAuth client ID>
   GoogleCalendar__ClientSecret=<OAuth client secret>
   GoogleCalendar__RedirectUri=https://localhost:7277/api/integrations/google-calendar/callback
   GoogleCalendar__DataProtectionKeysPath=<absolute persistent private directory>
   ```

   Restrict the key directory to the API's service account. Keep these keys across restarts; Windows protects explicitly configured keys with DPAPI for the current process identity. Other deployments must protect the directory/storage appropriately. Instances sharing calendar credentials must share compatible Data Protection keys and protection configuration.

5. Restart the backend. As the doctor, call `POST /api/doctors/me/google-calendar/connect`, then open the returned `authorizationUrl` in a browser. The callback returns `204` when connected; the frontend can poll `GET /api/doctors/me/google-calendar` for `{ enabled, connected, requiresReconnection }`.

The authorization flow requests `calendar.events.owned` and offline access. It uses PKCE and a hashed, single-use, ten-minute state record tied to the initiating doctor. Tokens stay protected on the server. The callback does not accept a doctor ID from the browser.

The backend exports to the doctor's primary calendar. Events contain a generic private title, appointment reference, and UTC times. Patient names, contact information, reason, and clinical notes are excluded. Unrelated Google events do not affect booking, and editing Google does not modify backend appointments.

## Worker and failure handling

Appointment creation, rescheduling, and cancellation persist an outbox record in the same save as the appointment/history. With Google enabled and connected, `calendarSync.status` is `Pending`; otherwise it is `NotSynced`. Connecting a doctor queues existing appointments whose end is in the future.

The hosted worker polls every ten seconds by default. It creates/updates a stable event ID and removes the event for cancellation. Missing events during deletion are treated as success. Operational status changes preserve the exported event. `calendarSync` returns provider, event ID/URL, last action (`Created`, `Updated`, `Removed`), last successful time, and a sanitized error.

Worker leases coordinate exports for the same appointment and expire after two minutes if an instance stops. These leases do not participate in booking conflict validation. Revision checks prevent an old HTTP response from marking a newer reschedule/cancellation synced. The next job reconciles the latest appointment.

Transient errors receive up to five attempts by default, starting at 30 seconds and increasing exponentially up to 15 minutes. Exhausted attempts produce `Failed`; Administrator/Staff can queue a fresh attempt through `/calendar-sync`. Expired access tokens refresh automatically; revoked authorization sets `requiresReconnection`. Reconnect the doctor before retrying authorization failures.

`DELETE /api/doctors/me/google-calendar` removes local credentials, closes pending jobs, and attempts token revocation. Existing exported events remain in Google. Calendar outages do not undo appointment saves.

## Tests and frontend handoff

```powershell
dotnet test HISRadiologyDepartment.Tests/HISRadiologyDepartment.Tests.csproj

# Optional real PostgreSQL tests. Use a disposable server and a user with CREATEDB.
$env:HIS_TEST_POSTGRES = 'Host=localhost;Database=postgres;Username=<test-user>;Password=<test-password>'
dotnet test HISRadiologyDepartment.Tests/HISRadiologyDepartment.Tests.csproj
```

PostgreSQL tests create/drop only generated `his_test_<guid>` databases. They exercise migrations/upgrades, service queries, save rollback, outbox retries, token failures, stale exports, and expired worker leases. Without that environment variable, only these PostgreSQL tests are skipped. Google HTTP tests use fake handlers and do not contact real Google accounts.

`HISRadiologyDepartmentAPI/Appointments.http` contains manual requests. For a live Google smoke test: connect a dedicated test doctor, book a future appointment, wait for Synced, reschedule and verify the same event moves, then cancel and verify the event disappears. Confirm ordinary status changes preserve the event and that clinical notes are absent from its contents.

The existing Angular HTTP adapter already matches these appointment routes and response fields. Frontend changes to coordinate separately:

- Restrict the duration selector to the configured slot length (30 by default).
- Make doctors' appointment controls read-only and expose their assigned schedules consistently with backend permissions.
- Add Google connect/status/disconnect controls; poll appointment details while calendar synchronization is Pending.
- Add staff controls for working hours and time off, or use the supplied HTTP requests initially.
- Switch appointments from mock to HTTP only after integration acceptance. This backend change does not alter frontend mode settings.

References: [Google server-side OAuth](https://developers.google.com/identity/protocols/oauth2/web-server), [event insertion](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert), and [Calendar error handling](https://developers.google.com/workspace/calendar/api/guides/errors).
