# Appointment backend integration

The development environment now uses the real doctor and appointment APIs at `https://localhost:7277/api`. Other modules retain their previous modes. The explicit mock build (`npm start -- --configuration mock`) remains available.

## Clinic setup

1. Apply the backend migrations and start the API. Trust its local HTTPS certificate if needed.
2. Sign in again so the session includes the current linked `patientId` or `doctorId`.
3. As Administrator or Staff, open **Appointments → Doctor schedules** (`/appointments/schedules`). Choose a referring physician, add weekly working windows in Cairo time, and save. No configured hours means no bookable slots.
4. Add or remove time off on the same page. The API rejects schedule changes that would invalidate existing appointments; reschedule those appointments first.
5. Book through **Appointments → Book appointment**. Booking and rescheduling use fixed 30-minute slots, matching the backend default. If the clinic changes its configured duration, update `DEFAULT_DURATION` and `DURATIONS` in `appointment.rules.ts` to match.

Doctors have read-only access to their assigned appointments. Patients can book, reschedule, and cancel their own future Scheduled/Confirmed appointments. Administrator/Staff control operational statuses, reopening a no-show, schedule management, and calendar retry. The API enforces ownership independently of the UI.

Check-in appears at the appointment start; no-show appears at its end. Cancellation and rescheduling disappear at the start. Appointment details refresh pending calendar synchronization every three seconds and stop when it succeeds/fails or the page closes. After a booking conflict, availability reloads so a taken slot cannot be selected again from stale results.

## Doctor Google Calendar connection

The clinic must enable Google Calendar in the backend and configure its OAuth client and persistent token protection keys. No Google client secret or token is stored in this frontend.

As a linked doctor, open **My profile → Google Calendar**. Select **Connect Google Calendar**, then **Continue with Google**. Complete consent in the new tab. The backend callback returns HTTP 204; the profile page polls connection status automatically. Once it shows Connected, close the Google tab. Reconnection and disconnection use the same panel. Existing exported events remain in Google after disconnection.

Appointments export to the doctor's primary calendar. This is one-way synchronization: unrelated Google events do not block booking, and Google edits do not modify backend appointments.

## Wire compatibility

- Appointment URLs and DTOs continue to use the existing `HttpAppointmentsService` contract.
- Schedule APIs: `GET/PUT /doctors/{id}/working-hours`, `GET/POST /doctors/{id}/time-off`, and `DELETE /doctors/{id}/time-off/{timeOffId}`.
- Google APIs: `GET/DELETE /doctors/me/google-calendar` and `POST /doctors/me/google-calendar/connect`.
- Doctor creation/update now send JSON, as required by the backend. Doctor photo editing is hidden in HTTP mode because that API does not support photo upload. Newly created doctor accounts show their temporary password once before leaving the creation page.
- Weekly times and time-off inputs use Cairo time; requests store actual instants as UTC. Slot-day boundaries include Cairo's 23-hour/25-hour daylight-saving days, and nonexistent/repeated time-off wall times are rejected.

## Verification

```sh
npm run test:contract
npm test -- --watch=false
npm run build
```

Tests cover capability restrictions, exact action-time boundaries, daylight saving, appointment/schedule/Google HTTP contracts, pending sync polling/recovery, and doctor OAuth connection UI. A real Google smoke test still requires backend credentials and a dedicated test account.
