/**
 * Stage 18 (Phase A) — Department CRUD Security Tests
 *
 * Coordinator CAN create/update/deactivate departments (DEPARTMENT_MANAGE).
 * HOD CANNOT create/modify departments (no DEPARTMENT_MANAGE). Reads are open
 * to any authenticated user. Code uniqueness enforced; validation + audit
 * rows verified.
 *
 * Prerequisites: server running at http://localhost:5000, seeded DB.
 */

import http from 'node:http';

const BASE = 'http://localhost:5000/api/v1';

function request(method, path, { token, body } = {}) {
  return new Promise((resolve) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const req = http.request({ hostname: 'localhost', port: 5000, path: `/api/v1${path}`, method, headers }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
    });
    req.on('error', (e) => resolve({ status: 0, body: `RESET: ${e.message}` }));
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

const GET  = (p, t)    => request('GET',   p, { token: t });
const POST = (p, t, b) => request('POST',  p, { token: t, body: b });
const PATCH= (p, t, b) => request('PATCH', p, { token: t, body: b });

let passed = 0;
let failed = 0;
const failures = [];

function assert(label, condition, detail = '') {
  if (condition) {
    passed++;
  } else {
    failed++;
    failures.push({ label, detail });
    console.log(`  FAIL  ${label}  ${detail}`);
  }
}

async function login(email) {
  const r = await POST('/auth/login', null, { email, password: 'Password123!' });
  return r.body?.data?.accessToken;
}

let createdId = null;

try {
  const coordToken = await login('coordinator@uimms.edu');
  assert('coordinator login works', !!coordToken);
  const hodToken = await login('hod@uimms.edu');
  assert('hod login works', !!hodToken);

  // ── Reads are open to authenticated users ──────────────────────────────
  const hodList = await GET('/departments', hodToken);
  assert('HOD can read department list', hodList.status === 200, `got ${hodList.status}`);

  // ── Coordinator create ─────────────────────────────────────────────────
  const code = `S18-${Date.now().toString().slice(-6)}`;
  const create = await POST('/departments', coordToken, { name: 'Stage 18 QA Dept', code, description: 'created for regression' });
  assert('Coordinator creates department (201)', create.status === 201, `got ${create.status}: ${JSON.stringify(create.body)}`);
  createdId = create.body?.data?.id;
  assert('create returns id', !!createdId);
  assert('code stored uppercase', create.body?.data?.code === code.toUpperCase(), `got ${create.body?.data?.code}`);

  // ── Duplicate code conflict ────────────────────────────────────────────
  const dup = await POST('/departments', coordToken, { name: 'Dup', code });
  assert('duplicate code -> 409', dup.status === 409, `got ${dup.status}: ${JSON.stringify(dup.body)}`);

  // ── Validation ─────────────────────────────────────────────────────────
  const badCode = await POST('/departments', coordToken, { name: 'X', code: 'BAD CODE!' });
  assert('invalid code -> 422', badCode.status === 422, `got ${badCode.status}`);
  const emptyName = await POST('/departments', coordToken, { name: '', code: 'ZZ1' });
  assert('empty name -> 422', emptyName.status === 422, `got ${emptyName.status}`);
  const extraField = await POST('/departments', coordToken, { name: 'X', code: 'ZZ2', hacker: 1 });
  assert('unknown field (strict) -> 422', extraField.status === 422, `got ${extraField.status}`);

  // ── Read detail ────────────────────────────────────────────────────────
  const detail = await GET(`/departments/${createdId}`, coordToken);
  assert('get department detail', detail.status === 200 && detail.body?.data?.id === createdId, `got ${detail.status}`);
  const missing = await GET('/departments/00000000-0000-0000-0000-000000000000', coordToken);
  assert('unknown department -> 404', missing.status === 404, `got ${missing.status}`);
  const badId = await GET('/departments/not-a-uuid', coordToken);
  assert('non-uuid id -> 422', badId.status === 422, `got ${badId.status}`);

  // ── Update ─────────────────────────────────────────────────────────────
  const upd = await PATCH(`/departments/${createdId}`, coordToken, { description: 'updated by test' });
  assert('Coordinator updates department', upd.status === 200, `got ${upd.status}`);
  assert('update persisted', upd.body?.data?.description === 'updated by test');

  const updCode = await PATCH(`/departments/${createdId}`, coordToken, { code: `${code}-B` });
  assert('update code persists uppercased', updCode.status === 200 && updCode.body?.data?.code === `${code}-B`, `got ${updCode.status}`);

  // ── Status toggle ──────────────────────────────────────────────────────
  const deact = await PATCH(`/departments/${createdId}/status`, coordToken, { isActive: false });
  assert('deactivate -> isActive false', deact.status === 200 && deact.body?.data?.isActive === false, `got ${deact.status}: ${JSON.stringify(deact.body)}`);
  const react = await PATCH(`/departments/${createdId}/status`, coordToken, { isActive: true });
  assert('reactivate -> isActive true', react.status === 200 && react.body?.data?.isActive === true, `got ${react.status}`);

  // ── HOD must never mutate ──────────────────────────────────────────────
  const hodCreate = await POST('/departments', hodToken, { name: 'Hod Dept', code: 'HODX' });
  assert('HOD cannot create -> 403', hodCreate.status === 403, `got ${hodCreate.status}`);
  const hodPatch = await PATCH(`/departments/${createdId}`, hodToken, { name: 'Hacked' });
  assert('HOD cannot update -> 403', hodPatch.status === 403, `got ${hodPatch.status}`);
  const hodStatus = await PATCH(`/departments/${createdId}/status`, hodToken, { isActive: false });
  assert('HOD cannot deactivate -> 403', hodStatus.status === 403, `got ${hodStatus.status}`);

  // ── Unauthenticated ────────────────────────────────────────────────────
  const anon = await GET('/departments');
  assert('anonymous read denied', anon.status === 401 || anon.status === 403, `got ${anon.status}`);

  // ── Audit rows were written ────────────────────────────────────────────
  const audit = await GET('/audit-logs?entityType=Department', coordToken);
  const actions = (audit.body?.data || []).map((a) => a.action);
  assert('audit has DEPARTMENT_CREATED', actions.includes('DEPARTMENT_CREATED'), JSON.stringify(actions));
  assert('audit has DEPARTMENT_UPDATED', actions.includes('DEPARTMENT_UPDATED'), JSON.stringify(actions));
} catch (e) {
  failed++;
  failures.push({ label: 'unhandled error', detail: e.message });
  console.log('  ERR', e.message);
} finally {
  // Cleanup: deactivate whatever was created (soft delete preserves history).
  if (createdId) {
    const t = await login('coordinator@uimms.edu');
    await PATCH(`/departments/${createdId}/status`, t, { isActive: false }).catch(() => {});
  }
}

console.log(`\nSTAGE 18 (DEPARTMENTS): ${passed} passed, ${failed} failed`);
if (failures.length) console.log(JSON.stringify(failures, null, 2));
process.exit(failed ? 1 : 0);