// Contract tests: the pure functions that decide what goes on the wire and who may do what.
// No Angular, no network. Run with: npm run test:contract
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const out = (p) => require(path.join(__dirname, '..', '.contract-test', 'app', 'core', p));
const wire = out('patients/patient-wire');
const caps = out('capabilities');
const time = out('time');
const paging = out('paging');
const fmt = out('format');
const examRules = out('exams/exam.rules');
const apptRules = out('appointments/appointment.rules');
const fileModels = out('files/file.models');
const modes = out('modes');
const roles = out('roles');
const scope = out('patient-scope');
const apptScope = out('appointments/appointment-scope');

const patient = (over = {}) => ({
  fullName: 'Layla Ahmed', dateOfBirth: '1990-05-17', gender: 'Female', phone: '+971501234567', email: null, address: null, photo: null, ...over,
});

// ---------------- Phase 1: patients ----------------

test('GET /patients: one endpoint with paging, search and sort (default newest)', () => {
  assert.deepEqual(wire.patientListParams({ page: 2, pageSize: 10 }), { page: '2', pageSize: '10', sort: 'newest' });
  assert.deepEqual(wire.patientListParams({ page: 1, pageSize: 10, search: '  Layla ', sort: 'name' }), { page: '1', pageSize: '10', search: 'Layla', sort: 'name' });
});

test('blank search is not sent', () => {
  assert.equal('search' in wire.patientListParams({ page: 1, pageSize: 10, search: '   ' }), false);
});

test('PATCH sends "" so a cleared email/address is really cleared', () => {
  const b = wire.patchBody(patient());
  assert.equal(b.email, '');
  assert.equal(b.address, '');
  assert.equal(b.phoneNumber, '+971501234567');
  const kept = wire.patchBody(patient({ email: 'a@b.co', address: 'Cairo' }));
  assert.equal(kept.email, 'a@b.co');
  assert.equal(kept.address, 'Cairo');
});

test('POST multipart leaves blank optional fields out and names the phone field phoneNumber', () => {
  const fd = wire.createForm(patient());
  assert.equal(fd.get('phoneNumber'), '+971501234567');
  assert.equal(fd.has('email'), false);
  assert.equal(fd.has('address'), false);
  assert.equal(fd.has('photo'), false);
  const fd2 = wire.createForm(patient({ email: 'a@b.co', photo: new File(['x'], 'p.png', { type: 'image/png' }) }));
  assert.equal(fd2.get('email'), 'a@b.co');
  assert.equal(fd2.get('photo').name, 'p.png');
});

// ---------------- roles and capabilities ----------------

test('capability matrix: who can do what', () => {
  const can = caps.hasCapability;
  assert.equal(can('Patient', 'patients.view'), false);
  assert.equal(can('Patient', 'appointments.book'), true);
  assert.equal(can('Patient', 'exams.request'), false);
  assert.equal(can('Staff', 'exams.report'), false);
  assert.equal(can('Radiologist', 'exams.report'), true);
  assert.equal(can('ReferringPhysician', 'exams.request'), true);
  assert.equal(can('Radiologist', 'exams.request'), false);
  for (const r of ['Staff', 'Radiologist', 'ReferringPhysician', 'Patient']) {
    assert.equal(can(r, 'dashboard.view'), false, r);
    assert.equal(can(r, 'users.manage'), false, r);
    assert.equal(can(r, 'doctors.manage'), false, r);
  }
  assert.equal(can('Administrator', 'dashboard.view'), true);
  assert.equal(can(null, 'appointments.view'), false);
});

test('appointments.book: Administrator, Staff and Patient only; ReferringPhysician keeps read-only access', () => {
  const can = caps.hasCapability;
  for (const r of ['Administrator', 'Staff', 'Patient']) assert.equal(can(r, 'appointments.book'), true, r);
  for (const r of ['Radiologist', 'ReferringPhysician']) assert.equal(can(r, 'appointments.book'), false, r);
  assert.equal(can(null, 'appointments.book'), false);
  // ReferringPhysician still sees their appointments and works them, but cannot create or administer them
  assert.equal(can('ReferringPhysician', 'appointments.view'), true);
  assert.equal(can('ReferringPhysician', 'appointments.manageOwn'), true);
  assert.equal(can('ReferringPhysician', 'appointments.status'), true);
  assert.equal(can('ReferringPhysician', 'appointments.manage'), false);
  assert.equal(can('ReferringPhysician', 'appointments.sync'), false);
  // patient scoping is unchanged: linked patients only, never all
  assert.equal(scope.patientScope('ReferringPhysician'), 'linked');
  assert.equal(can('ReferringPhysician', 'patients.viewAll'), false);
  assert.equal(can('ReferringPhysician', 'patients.viewLinked'), true);
});

test('doctors are Radiologist and ReferringPhysician', () => {
  assert.equal(roles.isDoctorRole('Radiologist'), true);
  assert.equal(roles.isDoctorRole('ReferringPhysician'), true);
  assert.equal(roles.isDoctorRole('Staff'), false);
});

test('module modes: mock auth cannot be mixed with http modules', () => {
  const base = { auth: 'mock', registration: 'mock', patients: 'mock', doctors: 'mock', inquiries: 'mock', users: 'mock', profiles: 'mock', appointments: 'mock', exams: 'mock', files: 'mock', dashboard: 'mock' };
  assert.doesNotThrow(() => modes.assertValidModes(base));
  assert.throws(() => modes.assertValidModes({ ...base, patients: 'http' }), /patients/);
  assert.throws(() => modes.assertValidModes({ ...base, auth: 'http' }), /registration/);
  assert.doesNotThrow(() => modes.assertValidModes({ ...base, auth: 'http', registration: 'off', patients: 'http' }));
});

// ---------------- time (Africa/Cairo, DST) ----------------

test('Cairo local time converts to the right UTC instant in winter and summer', () => {
  assert.equal(time.cairoLocalToUtc('2026-12-20', '10:00'), '2026-12-20T08:00:00.000Z'); // UTC+2
  assert.equal(time.cairoLocalToUtc('2026-07-15', '10:00'), '2026-07-15T07:00:00.000Z'); // UTC+3 (DST)
});

test('either side of the April DST change', () => {
  assert.equal(time.cairoLocalToUtc('2026-04-23', '10:00'), '2026-04-23T08:00:00.000Z');
  assert.equal(time.cairoLocalToUtc('2026-04-26', '10:00'), '2026-04-26T07:00:00.000Z');
});

test('a late UTC evening is already the next Cairo day', () => {
  assert.equal(time.cairoDateKey('2026-12-19T22:30:00Z'), '2026-12-20');
  assert.equal(time.cairoTimeKey('2026-12-19T22:30:00Z'), '00:30');
});

test('round trip: local -> UTC -> local', () => {
  for (const [d, t] of [['2026-01-05', '09:00'], ['2026-06-30', '16:30'], ['2026-10-29', '12:15'], ['2026-04-24', '12:00']]) {
    const utc = time.cairoLocalToUtc(d, t);
    assert.equal(time.cairoDateKey(utc), d);
    assert.equal(time.cairoTimeKey(utc), t);
  }
});

test('week helpers: Sunday-first, 2026-12-20 is a Sunday', () => {
  assert.equal(time.weekday('2026-12-20'), 0);
  assert.equal(time.weekStart('2026-12-24'), '2026-12-20');
  assert.equal(time.addDays('2026-12-30', 3), '2027-01-02');
});

test('a bare calendar date is never shifted by the time zone', () => {
  assert.equal(time.formatCairo('1990-05-17', 'date'), '17 May 1990');
});

// ---------------- appointments ----------------

test('appointment rules: status moves and overlap', () => {
  assert.deepEqual(apptRules.nextStatuses('Scheduled'), ['Confirmed', 'CheckedIn', 'NoShow']);
  assert.deepEqual(apptRules.nextStatuses('CheckedIn'), ['Completed']);
  assert.deepEqual(apptRules.nextStatuses('Completed'), []);
  assert.equal(apptRules.canReschedule('Scheduled'), true);
  assert.equal(apptRules.canCancel('Completed'), false);
  // half-open intervals: back-to-back slots do not conflict
  assert.equal(apptRules.overlaps(0, 30, 30, 60), false);
  assert.equal(apptRules.overlaps(0, 30, 29, 60), true);
});

// ---------------- exams ----------------

test('exam workflow moves one stage forward only', () => {
  assert.equal(examRules.nextStatus('Pending'), 'CheckedIn');
  assert.equal(examRules.nextStatus('AwaitingReview'), 'ReportFinalized');
  assert.equal(examRules.nextStatus('ReportFinalized'), null);
});

test('exam workflow: who may advance', () => {
  const e = (status) => ({ status });
  assert.equal(examRules.canAdvance('Staff', e('Pending')), true); // check-in
  assert.equal(examRules.canAdvance('Radiologist', e('Pending')), false);
  assert.equal(examRules.canAdvance('Radiologist', e('CheckedIn')), true); // start exam
  assert.equal(examRules.canAdvance('Staff', e('AwaitingReview')), false); // finalize
  assert.equal(examRules.canAdvance('Radiologist', e('AwaitingReview')), true);
  assert.equal(examRules.canAdvance('Patient', e('Pending')), false);
  assert.equal(examRules.canAdvance('Administrator', e('ReportFinalized')), false);
});

test('report authoring is Radiologist-only: write, save and finalize', () => {
  const e = (status) => ({ status });
  for (const r of ['Administrator', 'Staff', 'ReferringPhysician', 'Patient']) {
    assert.equal(caps.hasCapability(r, 'exams.report'), false, r);
    assert.equal(examRules.canAdvance(r, e('AwaitingReview')), false, `${r} must not finalize`);
  }
  assert.equal(caps.hasCapability('Radiologist', 'exams.report'), true);
  assert.equal(examRules.canAdvance('Radiologist', e('AwaitingReview')), true);
  // Administrator may still read exams and move the earlier stages
  assert.equal(caps.hasCapability('Administrator', 'exams.view'), true);
  assert.equal(examRules.canAdvance('Administrator', e('CheckedIn')), true);
});

test('exam stages: Radiologist, Staff and Administrator move InProgress and AwaitingReview', () => {
  const e = (status) => ({ status });
  for (const r of ['Administrator', 'Staff', 'Radiologist']) {
    assert.equal(examRules.canAdvance(r, e('CheckedIn')), true, `${r} -> InProgress`);
    assert.equal(examRules.canAdvance(r, e('InProgress')), true, `${r} -> AwaitingReview`);
  }
  assert.equal(examRules.canAdvance('ReferringPhysician', e('InProgress')), false);
  assert.equal(examRules.canAdvance('Radiologist', e('Pending')), false); // check-in is front desk
});

test('appointment No-show is recoverable by Administrator and Staff only', () => {
  assert.equal(apptRules.canReopen('NoShow'), true);
  for (const s of ['Scheduled', 'Confirmed', 'CheckedIn', 'Completed', 'Cancelled']) assert.equal(apptRules.canReopen(s), false, s);
  for (const r of ['Administrator', 'Staff']) assert.equal(caps.hasCapability(r, 'appointments.reopen'), true, r);
  for (const r of ['Radiologist', 'ReferringPhysician', 'Patient']) assert.equal(caps.hasCapability(r, 'appointments.reopen'), false, r);
  // the ordinary forward moves do not offer a way out of No-show: reopening is its own, audited action
  assert.deepEqual(apptRules.nextStatuses('NoShow'), []);
  assert.equal(apptRules.isActive('NoShow'), false); // the slot is released
  assert.ok(apptRules.MIN_NOTE >= 3);
});

test('appointments are locked to the signed-in identity for doctors and patients', () => {
  assert.deepEqual(apptScope.appointmentScope({ role: 'ReferringPhysician', doctorId: 'doc5' }), { locked: true, doctorId: 'doc5', unlinked: false });
  assert.deepEqual(apptScope.appointmentScope({ role: 'Radiologist', doctorId: 'doc1' }), { locked: true, doctorId: 'doc1', unlinked: false });
  assert.deepEqual(apptScope.appointmentScope({ role: 'Patient', patientId: 'pat2' }), { locked: true, patientId: 'pat2', unlinked: false });
  for (const role of ['Administrator', 'Staff']) assert.deepEqual(apptScope.appointmentScope({ role, doctorId: 'x' }), { locked: false, unlinked: false });
  // a doctor account without a doctorId is flagged instead of silently listing nothing
  assert.equal(apptScope.appointmentScope({ role: 'ReferringPhysician', doctorId: null }).unlinked, true);
  assert.equal(apptScope.appointmentScope({ role: 'Patient', patientId: undefined }).unlinked, true);
  assert.equal(apptScope.appointmentScope(null).locked, false);
});

test('report validation', () => {
  assert.deepEqual(Object.keys(examRules.reportErrors({})).sort(), ['findings', 'impression', 'outcome']);
  const ok = { findings: 'f', impression: 'i', outcome: 'Normal', followUp: { recommended: false } };
  assert.deepEqual(examRules.reportErrors(ok), {});
  assert.ok(examRules.reportErrors({ ...ok, followUp: { recommended: true, recommendation: ' ' } })['recommendation']);
  assert.equal(examRules.reportEditable({ status: 'AwaitingReview' }), true);
  assert.equal(examRules.reportEditable({ status: 'ReportFinalized' }), false);
});

// ---------------- files, paging, formatting ----------------

test('upload validation', () => {
  const f = (size, type) => ({ size, type });
  assert.equal(fileModels.validateUpload(f(1000, 'application/pdf')), null);
  assert.match(fileModels.validateUpload(f(0, 'application/pdf')), /empty/);
  assert.match(fileModels.validateUpload(f(26 * 1024 * 1024, 'image/png')), /25 MB/);
  assert.match(fileModels.validateUpload(f(10, 'application/zip')), /PDF, PNG/);
});

test('paginate and queryRecord', () => {
  const p = paging.paginate([1, 2, 3, 4, 5], 2, 2);
  assert.deepEqual(p, { items: [3, 4], page: 2, pageSize: 2, totalCount: 5, totalPages: 3 });
  assert.deepEqual(paging.queryRecord({ a: 1, b: '', c: null, d: undefined, e: ' x ' }), { a: '1', e: 'x' });
});

test('humanize and formatBytes', () => {
  assert.equal(fmt.humanize('XRay'), 'X-ray');
  assert.equal(fmt.humanize('AwaitingReview'), 'Awaiting review');
  assert.equal(fmt.humanize('NoShow'), 'No show');
  assert.equal(fmt.formatBytes(1536), '1.5 KB');
  assert.equal(fmt.formatBytes(5 * 1024 * 1024), '5.0 MB');
});

// ---------------- patient visibility ----------------

test('patient scope per role', () => {
  assert.equal(scope.patientScope('Administrator'), 'all');
  assert.equal(scope.patientScope('Staff'), 'all');
  assert.equal(scope.patientScope('Radiologist'), 'linked');
  assert.equal(scope.patientScope('ReferringPhysician'), 'linked');
  assert.equal(scope.patientScope('Patient'), 'self');
  assert.equal(scope.patientScope(null), 'none');
  // the umbrella capability still covers all four staff roles, and the split is exact
  for (const r of ['Administrator', 'Staff', 'Radiologist', 'ReferringPhysician']) assert.equal(caps.hasCapability(r, 'patients.view'), true, r);
  assert.equal(caps.hasCapability('Radiologist', 'patients.viewAll'), false);
  assert.equal(caps.hasCapability('Patient', 'patients.view'), false);
  assert.equal(caps.hasCapability('ReferringPhysician', 'patients.manage'), false);
});

test('radiologist patients = exams in their queue + own appointments (one rule for Exams, Appointments, Patients)', () => {
  const u = { id: 'acc3', role: 'Radiologist', fullName: 'Rad', doctorId: 'doc1' };
  const appts = [{ patientId: 'pA', doctorId: 'doc1' }, { patientId: 'pB', doctorId: 'doc9' }];
  const exams = [
    { patientId: 'p1', status: 'InProgress', assignedRadiologistId: 'doc1' },
    { patientId: 'p2', status: 'InProgress', assignedRadiologistId: 'doc2' },       // someone else's
    { patientId: 'p3', status: 'CheckedIn', assignedRadiologistId: null },            // unassigned, checked in: in the queue
    { patientId: 'p4', status: 'Pending', assignedRadiologistId: null },             // front-desk matter: not yet
    { patientId: 'p5', status: 'ReportFinalized', assignedRadiologistId: 'doc1' },
  ];
  assert.deepEqual([...scope.linkedPatientIds(u, appts, exams)].sort(), ['p1', 'p3', 'p5', 'pA']);
  assert.deepEqual([...scope.linkedPatientIds({ ...u, doctorId: null }, appts, exams)], []);
  // the patient list can never be narrower than the exam list
  const rules = out('exams/exam.rules');
  for (const e of exams) assert.equal(rules.inRadiologistQueue(e, 'doc1'), scope.linkedPatientIds(u, [], [e]).has(e.patientId));
});

test('working an exam keeps it in the radiologist queue (claim = assigned to them)', () => {
  const rules = out('exams/exam.rules');
  const claimed = { status: 'InProgress', assignedRadiologistId: 'doc1' };
  assert.equal(rules.inRadiologistQueue(claimed, 'doc1'), true);
  assert.equal(rules.inRadiologistQueue(claimed, 'doc2'), false);
});

test('doctor kind separates radiologists from referring physicians', () => {
  const k = out('doctors/doctor-kind');
  const list = [
    { fullName: 'A', specialty: 'Neuroradiology', kind: 'Radiologist' },
    { fullName: 'B', specialty: 'Internal Medicine', kind: 'ReferringPhysician' },
    { fullName: 'C', specialty: 'Breast Imaging' },                       // no kind from an older API: falls back to the specialty
    { fullName: 'D', specialty: 'Orthopedic Surgery' },
    { fullName: 'E', specialty: 'Pediatrics', role: 'ReferringPhysician' },
    { fullName: 'F', specialty: 'Pediatric Radiology', kind: 'ReferringPhysician' }, // an explicit kind always wins
  ];
  assert.deepEqual(k.assignableRadiologists(list).map((d) => d.fullName), ['A', 'C']);
  const g = k.groupDoctors(list);
  assert.deepEqual(g.map((x) => x.kind), ['Radiologist', 'ReferringPhysician']);
  assert.deepEqual(g[1].items.map((d) => d.fullName), ['B', 'D', 'E', 'F']);
  assert.deepEqual(k.groupDoctors([list[0]]).map((x) => x.kind), ['Radiologist']);
});

test('referring physician is linked through own referrals, appointments and exams', () => {
  const u = { id: 'acc4', role: 'ReferringPhysician', fullName: 'Dr Ref', doctorId: 'doc5' };
  const appts = [
    { patientId: 'p1', doctorId: 'doc5' },
    { patientId: 'p2', doctorId: 'doc9' },
    { patientId: 'p3', doctorId: 'doc9', createdByName: 'Dr Ref' },
  ];
  const exams = [
    { patientId: 'p4', requestedById: 'acc4' },
    { patientId: 'p5', requestedById: 'acc7', requestedByName: 'Someone Else' },
    { patientId: 'p6', requestedById: 'acc7', requestedByName: 'Dr Ref' },
  ];
  assert.deepEqual([...scope.linkedPatientIds(u, appts, exams)].sort(), ['p1', 'p3', 'p4', 'p6']);
  assert.equal(scope.linkedPatientIds({ id: 's', role: 'Staff', fullName: 'S' }, appts, exams).size, 0);
});

test('who may open a patient record', () => {
  const linked = new Set(['p1']);
  const doc = { id: 'a', role: 'Radiologist', fullName: 'R', doctorId: 'd' };
  assert.equal(scope.canOpenPatient({ id: 'a', role: 'Administrator', fullName: 'A' }, 'any', null), true);
  assert.equal(scope.canOpenPatient({ id: 'a', role: 'Staff', fullName: 'S' }, 'any', null), true);
  assert.equal(scope.canOpenPatient(doc, 'p1', linked), true);
  assert.equal(scope.canOpenPatient(doc, 'p2', linked), false);
  assert.equal(scope.canOpenPatient(doc, 'p1', null), false);
  const pat = { id: 'a', role: 'Patient', fullName: 'P', patientId: 'p9' };
  assert.equal(scope.canOpenPatient(pat, 'p9', null), true);
  assert.equal(scope.canOpenPatient(pat, 'p1', null), false);
  assert.equal(scope.canOpenPatient({ ...pat, patientId: null }, 'p9', null), false);
});

test('dev bypass and DICOM viewer modes are validated', () => {
  const base = { auth: 'http', registration: 'off', patients: 'http', doctors: 'http', inquiries: 'http', users: 'http', profiles: 'http', appointments: 'http', exams: 'http', files: 'http', dashboard: 'http', dicomViewer: 'http' };
  assert.doesNotThrow(() => modes.assertValidModes(base));
  const mockAuth = { ...base, auth: 'mock', registration: 'off', patients: 'mock', doctors: 'mock', inquiries: 'mock', users: 'mock', profiles: 'mock', appointments: 'mock', exams: 'mock', files: 'mock', dashboard: 'mock' };
  assert.doesNotThrow(() => modes.assertValidModes(mockAuth)); // dicomViewer 'http' only embeds a URL, so it may coexist with mock auth
});

test('modalities no longer include Mammography or Image-guided procedures', () => {
  const m = out('exams/exam.models');
  assert.deepEqual([...m.MODALITIES].sort(), ['CT', 'MRI', 'Ultrasound', 'XRay']);
  const labels = Object.values(out('exams/exam.rules').MODALITY_LABEL).join(' ').toLowerCase();
  assert.ok(!/mammograph|image-guided/.test(labels));
});

test('imaging history shows finalized reports only, never drafts', () => {
  const h = out('exams/exam-history');
  const fin = (id, at, extra = {}) => ({ id, status: 'ReportFinalized', modality: 'CT', bodyPart: 'Chest', report: { impression: 'Clear.', outcome: 'Normal', authorName: 'Dr A', finalizedAtUtc: at, ...extra } });
  const exams = [
    fin('e1', '2026-01-01T00:00:00Z'),
    fin('e2', '2026-03-01T00:00:00Z'),
    { id: 'e3', status: 'AwaitingReview', modality: 'MRI', bodyPart: 'Knee', report: { impression: 'DRAFT SECRET', outcome: 'Abnormal', finalizedAtUtc: null } },
    { id: 'e4', status: 'ReportFinalized', modality: 'XRay', bodyPart: 'Arm', report: { impression: 'no finalized timestamp', finalizedAtUtc: null } },
    { id: 'e5', status: 'Pending', modality: 'CT', bodyPart: 'Head', report: null },
  ];
  const r = h.imagingHistory(exams);
  assert.deepEqual(r.items.map((i) => i.id), ['e2', 'e1']);
  assert.equal(r.pending, 3);
  assert.ok(!JSON.stringify(r).includes('DRAFT SECRET'));
});

test('visit summary is compact and carries no free-text reason', () => {
  const v = out('appointments/visit-summary');
  const appts = Array.from({ length: 13 }, (_, i) => ({ id: 'a' + i, startUtc: `2026-0${(i % 9) + 1}-10T10:00:00Z`, status: 'Completed', doctorName: 'Dr X', reason: 'Suspected tumour' }));
  const r = v.visitSummaries(appts, 10);
  assert.equal(r.items.length, 10);
  assert.equal(r.more, 3);
  assert.ok(!JSON.stringify(r).includes('tumour'));
  assert.ok(r.items[0].startUtc >= r.items[9].startUtc);
});

test('patient self-service edits only Phone, Email and Address', () => {
  const caps = out('capabilities');
  assert.equal(caps.hasCapability('Patient', 'patients.editOwnContact'), true);
  for (const r of ['Administrator', 'Staff', 'Radiologist', 'ReferringPhysician']) assert.equal(caps.hasCapability(r, 'patients.editOwnContact'), false);
  assert.equal(caps.hasCapability('Patient', 'patients.manage'), false);
  const body = out('patients/patient-wire').contactPatchBody({ phone: ' 0100 123 4567 ', email: null, address: '  ' });
  assert.deepEqual(Object.keys(body).sort(), ['address', 'email', 'phoneNumber']);
  assert.deepEqual(body, { phoneNumber: '0100 123 4567', email: '', address: '' });
});
