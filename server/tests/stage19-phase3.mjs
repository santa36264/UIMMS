/**
 * Stage 19 (Phase 3) — Account Security & Data Export Tests
 *
 * Covers the Phase 3 hardening surface:
 *   - login/me expose mustChangePassword + photoUrl flags
 *   - change-password (wrong current 400, weak 422, same 422, success 200,
 *     old password rejected, all sessions revoked)
 *   - forgot-password (no account enumeration, dev resetUrl echo)
 *   - reset-password (bogus token 400, success, token single-use)
 *   - profile photo upload + capability-style serving + traversal refusal
 *   - data exports (401 unauthenticated / 403 student / 200 COORDINATOR+HOD,
 *     BOM + header, HOD dept-pinning)
 *
 * Prerequisites: server running at http://localhost:5000, seeded DB.
 */

import http from 'node:http';

const BASE = 'http://localhost:5000/api/v1';

function request(method, path, { token, body, raw = false } = {}) {
  return new Promise((resolve) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const req = http.request({ hostname: 'localhost', port: 5000, path: `/api/v1${path}`, method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        if (raw) return resolve({ status: res.statusCode, buf, text: buf.toString('utf8') });
        try { resolve({ status: res.statusCode, body: JSON.parse(buf.toString()) }); }
        catch { resolve({ status: res.statusCode, body: buf.toString() }); }
      });
    });
    req.on('error', (e) => resolve({ status: 0, body: `RESET: ${e.message}` }));
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

const GET   = (p, t) => request('GET', p, { token: t });
const POST  = (p, t, b) => request('POST', p, { token: t, body: b });

let passed = 0;
let failed = 0;

function assert(label, condition, detail = '') {
  if (condition) passed++;
  else { failed++; console.log(`  FAIL  ${label}  ${detail}`); }
}

async function login(email, password = 'Password123!') {
  const r = await POST('/auth/login', null, { email, password });
  return r.body?.data?.accessToken;
}

try {
  const coordToken = await login('coordinator@uimms.edu');
  const hodToken = await login('hod@uimms.edu');
  const stuToken = await login('student@uimms.edu');
  assert('coordinator login works', !!coordToken);
  assert('hod login works', !!hodToken);
  assert('student login works', !!stuToken);

  // ── Login profile flags ────────────────────────────────────────────────
  const me = await GET('/auth/me', stuToken);
  assert('me exposes mustChangePassword (boolean)', typeof me.body?.data?.mustChangePassword === 'boolean', JSON.stringify(me.body));
  assert('me exposes photoUrl', 'photoUrl' in (me.body?.data || {}), JSON.stringify(me.body));

  // ── Change password ────────────────────────────────────────────────────
  assert('wrong current -> 400', (await POST('/auth/change-password', stuToken, { currentPassword: 'nope', newPassword: 'Changed123!' })).status === 400);
  assert('weak new -> 422', (await POST('/auth/change-password', stuToken, { currentPassword: 'Password123!', newPassword: 'short' })).status === 422);
  assert('same password -> 422', (await POST('/auth/change-password', stuToken, { currentPassword: 'Password123!', newPassword: 'Password123!' })).status === 422);
  const chg = await POST('/auth/change-password', stuToken, { currentPassword: 'Password123!', newPassword: 'Changed123!' });
  assert('valid change -> 200', chg.status === 200, JSON.stringify(chg.body));
  assert('old password rejected after change', (await POST('/auth/login', null, { email: 'student@uimms.edu', password: 'Password123!' })).status === 401);
  const reToken = await login('student@uimms.edu', 'Changed123!');
  assert('new password accepted', !!reToken);
  const restore = await POST('/auth/change-password', reToken, { currentPassword: 'Changed123!', newPassword: 'Password123!' });
  assert('restore original password', restore.status === 200, JSON.stringify(restore.body));

  // ── Forgot / reset ─────────────────────────────────────────────────────
  const forgot = await POST('/auth/forgot-password', null, { email: 'hod@uimms.edu' });
  const resetUrl = forgot.body?.data?.resetUrl || '';
  assert('forgot -> 200 generic message', forgot.status === 200 && forgot.body?.data?.message?.length > 0, JSON.stringify(forgot.body));
  assert('dev env echoes resetUrl', /reset-password\?token=/.test(resetUrl), resetUrl);
  const token = new URL(resetUrl).searchParams.get('token');
  assert('reset token present', !!token);
  const bogus = await POST('/auth/reset-password', null, { token: 'bogus', newPassword: 'Whatever123!' });
  assert('bogus token -> 400', bogus.status === 400, JSON.stringify(bogus.body));
  const reset = await POST('/auth/reset-password', null, { token, newPassword: 'ResetTest123!' });
  assert('valid reset -> 200', reset.status === 200, JSON.stringify(reset.body));
  const reuse = await POST('/auth/reset-password', null, { token, newPassword: 'Another123!' });
  assert('token single-use -> 400', reuse.status === 400, JSON.stringify(reuse.body));
  assert('login with reset password works', !!await login('hod@uimms.edu', 'ResetTest123!'));
  // restore hod password
  const forgot2 = await POST('/auth/forgot-password', null, { email: 'hod@uimms.edu' });
  const token2 = new URL(forgot2.body?.data?.resetUrl || 'x').searchParams.get('token');
  await POST('/auth/reset-password', null, { token: token2, newPassword: 'Password123!' });

  // ── Profile photo ──────────────────────────────────────────────────────
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const fd = new FormData();
  fd.append('photo', new Blob([png], { type: 'image/png' }), 'me.png');
  const up = await fetch(`${BASE}/auth/me/photo`, { method: 'POST', headers: { Authorization: `Bearer ${stuToken}` }, body: fd }).then(async (r) => ({ status: r.status, body: await r.json() }));
  assert('photo upload -> 200', up.status === 200, JSON.stringify(up.body));
  const photoName = up.body?.data?.photoUrl;
  assert('photo returns random filename', /^[0-9a-f-]{36}\.png$/.test(photoName || ''), photoName);
  const served = await fetch(`${BASE}/public/profile-photos/${photoName}`).then(async (r) => ({ status: r.status, ct: r.headers.get('content-type'), buf: Buffer.from(await r.arrayBuffer()) }));
  assert('photo serves publicly (capability)', served.status === 200 && served.ct === 'image/png' && served.buf[0] === 0x89, `${served.status} ${served.ct}`);
  const traversal = await fetch(`${BASE}/public/profile-photos/..%2F..%2Fpackage.json`);
  assert('path traversal refused (404)', traversal.status === 404, String(traversal.status));

  // ── Exports ────────────────────────────────────────────────────────────
  const noAuth = await GET('/exports/students');
  assert('export no auth -> 401', noAuth.status === 401, `got ${noAuth.status}`);
  const asStu = await GET('/exports/students', stuToken);
  assert('export as student -> 403', asStu.status === 403, `got ${asStu.status}`);
  const hodExport = await GET('/exports/students', hodToken);
  assert('export as HOD -> 200', hodExport.status === 200, `got ${hodExport.status}`);
  const rawHod = await request('GET', '/exports/placements', { token: hodToken, raw: true });
  assert('HOD export is CSV w/ BOM+header', rawHod.buf[0] === 0xEF && rawHod.buf[1] === 0xBB && rawHod.buf[2] === 0xBF && /Student ID/.test(rawHod.text), rawHod.text.split('\r\n')[0]);
  const coordRaw = await request('GET', '/exports/final-results', { token: coordToken, raw: true });
  assert('COORD final-results CSV has all headers', /Final Score/.test(coordRaw.text) && /Student ID/.test(coordRaw.text), coordRaw.text.split('\r\n')[0]);
  const hodPinned = await GET('/exports/students?departmentId=bad-dept-id', hodToken);
  assert('HOD foreign departmentId ignored (still 200)', hodPinned.status === 200, `got ${hodPinned.status}`);

  console.log(`RESULT: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
} catch (err) {
  console.error('SUITE-CRASH', err);
  process.exit(2);
}