import assert from 'node:assert/strict';

/**
 * Phase 4 — Bulk import engine (stage20-import).
 * Area 7: CSV onboarding of students + academic supervisors.
 *
 * Covers: authz (roles), file acceptance (missing/oversize/extension),
 * header validation, dry-run semantics, half-open/error cohorts, per-row
 * error reporting, real creation (login, mustChangePassword, roles,
 * department assignment), duplicate detection, staff import, template
 * download, job list + creator-only detail, audit trail.
 */

import getPrisma from '../src/config/db.js';
import { writeAuditLog, AuditAction } from '../src/services/auditService.js';

const BASE = process.env.BASE_URL || 'http://localhost:5000/api/v1';

let passed = 0, failed = 0;
const tests = [];

function test(name, fn, { skip = false } = {}) {
  tests.push({ name, fn, skip });
}

async function runTests() {
  for (const t of tests) {
    if (t.skip) { console.log(`SKIP  ${t.name}`); continue; }
    try {
      await t.fn();
      passed++;
      console.log(`  ok  ${t.name}`);
    } catch (err) {
      failed++;
      console.log(`FAIL  ${t.name}\n      ${(err && err.message || err).toString().split('\n')[0]}`);
    }
  }
}

async function api(path, { method = 'GET', token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) { payload = form; } else if (body) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${BASE}${path}`, { method, headers, body: payload });
  return { status: res.status, json: await res.json().catch(() => null) };
}

const suffix = Date.now().toString().slice(-6);
const studentsCsv = [
  'firstName,lastName,email,studentId,departmentCode,programName,academicLevel,gender,phone',
  `Alpha,Temp,alpha.temp${suffix}@uimms.edu,I${suffix}-01,CE,Bachelor of Science,YEAR_1,MALE,+90 111`,
  `Beta,Temp,beta.temp${suffix}@uimms.edu,I${suffix}-02,se,Electrical Engineering,year 2,FEMALE,+90 222`,
].join('\n');

let coordToken = null;
let importedSugar = null;

test('Phase 4: endpoints require auth', async () => {
  const unauth = await api('/import/students', { method: 'POST' });
  assert.equal(unauth.status, 401);
  const jobList = await api('/import/jobs');
  assert.equal(jobList.status, 401);
});

test('Phase 4: students cannot import', async () => {
  const login = await api('/auth/login', { method: 'POST', body: { email: 'student@uimms.edu', password: 'Password123!' } });
  assert.equal(login.status, 200);
  const deny = await api('/import/students', { method: 'POST', token: login.json.data.accessToken });
  assert.equal(deny.status, 403);
});

test('Phase 4: HOD cannot import', async () => {
  const login = await api('/auth/login', { method: 'POST', body: { email: 'hod@uimms.edu', password: 'Password123!' } });
  const deny = await api('/import/staff', { method: 'POST', token: login.json.data.accessToken });
  assert.equal(deny.status, 403);
});

test('Phase 4: coordinator + template download', async () => {
  const login = await api('/auth/login', { method: 'POST', body: { email: 'coordinator@uimms.edu', password: 'Password123!' } });
  assert.equal(login.status, 200);
  coordToken = login.json.data.accessToken;

  const res = await fetch(`${BASE}/import/templates/students`, { headers: { Authorization: `Bearer ${coordToken}` } });
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.ok(/firstName,lastName,email,studentId,departmentCode,programName,academicLevel,gender,phone/.test(text));
  assert.ok(res.headers.get('content-type').includes('text/csv'));
});

test('Phase 4: missing file -> 400', async () => {
  const res = await api('/import/students', { method: 'POST', token: coordToken });
  assert.equal(res.status, 400);
});

test('Phase 4: wrong extension -> 422', async () => {
  const form = new FormData();
  form.append('file', new Blob(['a,b\n1,2'], { type: 'text/plain' }), 'data.txt');
  const res = await api('/import/students', { method: 'POST', token: coordToken, form });
  assert.equal(res.status, 422);
  assert.equal(res.json.code, 'VALIDATION_ERROR');
});

test('Phase 4: oversize file -> 422', async () => {
  const big = 'firstName,lastName\n' + 'x,y\n'.repeat(5 * 1024 * 1024); // >15MB limit
  const form = new FormData();
  form.append('file', new Blob([big], { type: 'text/csv' }), 'big.csv');
  const res = await api('/import/students', { method: 'POST', token: coordToken, form });
  assert.equal(res.status, 422);
});

test('Phase 4: missing required columns -> job FAILED', async () => {
  const form = new FormData();
  form.append('file', new Blob(['firstName,lastName\nA,B\n'], { type: 'text/csv' }), 'bad.csv');
  form.append('dryRun', 'true');
  const res = await api('/import/students', { method: 'POST', token: coordToken, form });
  assert.equal(res.status, 200);
  assert.equal(res.json.data.job.status, 'FAILED');
  assert.match(res.json.data.error, /Missing required columns/);
});

test('Phase 4: dry-run validates without creating', async () => {
  const form = new FormData();
  form.append('file', new Blob([studentsCsv], { type: 'text/csv' }), 'students.csv');
  form.append('dryRun', 'true');
  const res = await api('/import/students', { method: 'POST', token: coordToken, form });
  assert.equal(res.status, 200);
  const { job, rows } = res.json.data;
  assert.equal(job.status, 'COMPLETED');
  assert.equal(job.dryRun, true);
  assert.equal(job.importedCount, 2);
  assert.equal(job.errorCount, 0);
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => r.status === 'SUCCESS'));
  assert.ok(rows.every((r) => !r.data.tempPassword));
  // second row: department 'se' matched case-insensitively; programName intact
  assert.equal(rows[1].data.departmentCode, 'se');
});

test('Phase 4: per-row validation errors', async () => {
  const badCsv = [
    'firstName,lastName,email,studentId,departmentCode,programName,academicLevel',
    'X,Dup,r.x@uimms.edu,DUP-9,UNKNOWN,P,YEAR_9',
    `,NoFirst,,,CE,,`,
    'ok,ok,not-an-email,OK-9,CE,P,third year',
  ].join('\n');
  const form = new FormData();
  form.append('file', new Blob([badCsv], { type: 'text/csv' }), 'bad.csv');
  form.append('dryRun', 'true');
  const res = await api('/import/students', { method: 'POST', token: coordToken, form });
  assert.equal(res.status, 200);
  const { job, rows } = res.json.data;
  assert.equal(job.expectedCount, 3);
  assert.equal(job.importedCount, 0);
  assert.equal(job.errorCount, 3);
  assert.ok(rows.every((r) => r.status === 'ERROR'));
  assert.match(rows[0].errors.join('|'), /YEAR_1/);
  assert.ok(rows[1].errors.some((m) => /First name/.test(m)));
  assert.ok(rows[2].errors.some((m) => /Invalid email/.test(m)));
});

test('Phase 4: real import creates accounts + temp passwords', async () => {
  const form = new FormData();
  form.append('file', new Blob([studentsCsv], { type: 'text/csv' }), 'students.csv');
  const res = await api('/import/students', { method: 'POST', token: coordToken, form });
  assert.equal(res.status, 200);
  const { job, rows } = res.json.data;
  assert.equal(job.status, 'COMPLETED');
  assert.equal(job.dryRun, false);
  assert.equal(job.importedCount, 2);
  assert.equal(job.errorCount, 0);
  importedSugar = rows[0].data.tempPassword;
  assert.ok(importedSugar.length >= 8);
});

test('Phase 4: imported student can log in with temp password', async () => {
  assert.ok(importedSugar, 'requires prior test');
  const login = await api('/auth/login', { method: 'POST', body: { email: `alpha.temp${suffix}@uimms.edu`, password: importedSugar } });
  assert.equal(login.status, 200);
  const { user } = login.json.data;
  assert.equal(user.mustChangePassword, true);
  assert.ok(user.roles.includes('STUDENT'));
  // profile wired to department + level
  const me = await api('/auth/me', { token: login.json.data.accessToken });
  assert.ok(me.status === 200);
});

test('Phase 4: duplicate cohort is rejected per-row', async () => {
  const form = new FormData();
  form.append('file', new Blob([studentsCsv], { type: 'text/csv' }), 'students.csv');
  const res = await api('/import/students', { method: 'POST', token: coordToken, form });
  assert.equal(res.status, 200);
  const { job, rows } = res.json.data;
  assert.equal(job.importedCount, 0);
  assert.equal(job.errorCount, 2);
  assert.ok(rows.every((r) => r.status === 'ERROR'));
  assert.equal(rows[0].errors.length, 1);
  assert.match(rows[0].errors[0], /already|exists/i);
});

test('Phase 4: staff import creates ACADEMIC_SUPERVISOR', async () => {
  const staffCsv = 'firstName,lastName,email,departmentCode,specialization\n' +
    `Dr,Import,dr.import${suffix}@uimms.edu,CE,Machine Learning\n`;
  const form = new FormData();
  form.append('file', new Blob([staffCsv], { type: 'text/csv' }), 'staff.csv');
  const res = await api('/import/staff', { method: 'POST', token: coordToken, form });
  assert.equal(res.status, 200);
  assert.equal(res.json.data.job.importedCount, 1);
  const tmp = res.json.data.rows[0].data.tempPassword;
  assert.ok(tmp.length >= 8);
  const login = await api('/auth/login', { method: 'POST', body: { email: `dr.import${suffix}@uimms.edu`, password: tmp } });
  assert.equal(login.status, 200);
  assert.ok(login.json.data.user.roles.includes('ACADEMIC_SUPERVISOR'));
});

test('Phase 4: job list paginated', async () => {
  const res = await api('/import/jobs?limit=2', { token: coordToken });
  assert.equal(res.status, 200);
  assert.equal(res.json.data.items.length, 2);
  assert.ok(res.json.data.total >= 1);
});

test('Phase 4: job detail creator-only + exposes row report', async () => {
  const list = await api('/import/jobs', { token: coordToken });
  const jobId = list.json.data.items[0].id;
  const detail = await api(`/import/jobs/${jobId}`, { token: coordToken });
  assert.equal(detail.status, 200);
  assert.ok(Array.isArray(detail.json.data.rows));

  // A second coordinator (created at DB level) must get 404 — ownership, not just role.
  const prisma = getPrisma();
  const email = `other.coord${suffix}@uimms.edu`;
  await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      firstName: 'Other', lastName: 'Coordinator', email,
      passwordHash: await (await import('../src/auth/password.js')).hashPassword('Password123!'),
      isActive: true,
      roleAssignments: { create: { role: { connect: { role: 'COORDINATOR' } } } },
    },
  });
  const otherLogin = await api('/auth/login', { method: 'POST', body: { email, password: 'Password123!' } });
  const sneaky = await api(`/import/jobs/${jobId}`, { token: otherLogin.json.data.accessToken });
  assert.equal(sneaky.status, 404);
});

test('Phase 4: import audit trail recorded', async () => {
  const prisma = getPrisma();
  const logs = await prisma.auditLog.findMany({
    where: { entityType: 'ImportJob' },
    orderBy: { createdAt: 'desc' },
    take: 3,
    select: { action: true },
  });
  const actions = logs.map((l) => l.action);
  assert.ok(actions.includes(AuditAction.IMPORT_JOB_CREATED));
  assert.ok(actions.includes(AuditAction.IMPORT_JOB_COMPLETED));
});

await runTests();
console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);