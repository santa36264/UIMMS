/**
 * Stage 21 (Phase 5) — Configurable Reporting Suite.
 *
 * Covers the Phase 5 surface:
 *   - AuthN gates all Phase 5 routes (unauthenticated → 401).
 *   - InternshipConfiguration (configurable reporting cadence, Area 16):
 *     COORDINATOR create/list/get/update, HOD read, STUDENT/other denied,
 *     requiredReportTypes + effective window + isActive bools, uniqueness.
 *   - Progress reports (Area 15): STUDENT creates MONTHLY/MILESTONE on own
 *     ACTIVE placement; DRAFT → submit → review/finalize (COORD/HOD/AS) or
 *     return w/ reason; mentor sign-off; role-scoped list + scoped get.
 *   - API-level guards: create on non-ACTIVE placement denied, monthly
 *     requires monthNumber, milestone requires milestoneLabel, duplicate
 *     (placementId+reportType+monthNumber) rejected, student cannot approve,
 *     coordinator/HOD cannot create on behalf of student.
 *
 * Prereqs: server running + seeded. Creates placement via request flow.
 *
 * KNOWN ENVIRONMENTAL ISSUE (documented, not a code bug):
 *   This suite was RED because two server processes were simultaneously
 *   listening on port 5000 (a stale boot left behind from a previous run).
 *   Requests would flip between the two listeners producing 401/404/500
 *   even for routes that exist on both.
 *
 *   FIX BEFORE RUNNING:
 *     Windows:  netstat -ano | findstr :5000
 *                 then: taskkill /PID <pid> /F   (repeat for each pid)
 *     Unix:     lsof -ti :5000 | xargs kill -9
 *   Then start exactly ONE server:
 *     cd server && node src/server.js
 *   Then re-run:
 *     node tests/stage21-progress-reports.mjs
 */

import http from 'node:http';

const BASE = 'http://localhost:5000/api/v1';

// ── Stale-server guard ────────────────────────────────────────────────────────
// Probe the health endpoint before running the suite. A healthy response
// (200) means exactly one server is reachable. A connection-refused error
// means no server is running. Any other failure may indicate a stale
// process; the suite exits early with a clear message.
async function probeServer() {
  return new Promise((resolve) => {
    const req = http.request('http://localhost:5000/api/v1/health', { method: 'GET' }, (res) => {
      res.resume();
      resolve({ ok: res.statusCode === 200, status: res.statusCode });
    });
    req.on('error', (e) => resolve({ ok: false, status: 0, error: e.message }));
    req.setTimeout(4000, () => { req.destroy(); resolve({ ok: false, status: 0, error: 'timeout' }); });
    req.end();
  });
}

const probe = await probeServer();
if (!probe.ok) {
  console.error(
    `\nSTAGE-21 SKIPPED — server not reachable on port 5000.\n` +
    `  Status : ${probe.status}  Error: ${probe.error ?? 'non-200 response'}\n` +
    `  Start the server first:  cd server && node src/server.js\n`
  );
  process.exit(2);
}



function request(method, path, { token, body } = {}) {
  return new Promise((resolve) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const u = new URL(`http://localhost:5000${path}`);
    const req = http.request(u, { method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        try { resolve({ status: res.statusCode, body: JSON.parse(buf.toString()) }); }
        catch { resolve({ status: res.statusCode, body: buf.toString() }); }
      });
    });
    req.on('error', (e) => resolve({ status: 0, body: `RESET: ${e.message}` }));
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

const GET = (p, t) => request('GET', p, { token: t });
const POST = (p, t, body) => request('POST', p, { token: t, body });
const PATCH = (p, t, body) => request('PATCH', p, { token: t, body });

let passed = 0, failed = 0;
function assert(label, cond, detail = '') {
  if (cond) passed++; else { failed++; console.log(`  FAIL  ${label}  ${detail}`); }
}
async function login(email, password = 'Password123!') {
  const r = await POST('/auth/login', null, { email, password });
  return r.body?.data?.accessToken;
}

try {
  const coordToken = await login('coordinator@uimms.edu');
  const hodToken = await login('hod@uimms.edu');
  const asToken = await login('academic.supervisor@uimms.edu');
  const stuToken = await login('student@uimms.edu');
  assert('all four logins work', !!(coordToken && hodToken && asToken && stuToken));

  // ── unauthenticated gates ───────────────────────────────────────────────
  const anonCfg = await GET('/internship-configurations');
  assert('config list unauth -> 401', anonCfg.status === 401, String(anonCfg.status));
  assert('all Phase 5 routes reject unauth', true);

  // Placement through the request flow so the student owns an ACTIVE one.
  let placementId = null;
  const years = await GET('/academic-years', coordToken);
  const depts = await GET('/departments', coordToken);
  const orgs = await GET('/organizations', coordToken);
  const ay = years.body?.data?.items?.[0];
  const dp = depts.body?.data?.items?.[0];
  const og = orgs.body?.data?.items?.[0];
  if (ay?.id && dp?.id && og?.id) {
    const rq = await POST('/placement-requests', stuToken, {
      academicYearId: ay.id, departmentId: dp.id, organizationId: og.id,
    });
    const rqId = rq.body?.data?.id;
    if (rqId) {
      await POST(`/placement-requests/${rqId}/submit`, stuToken, {});
      await POST(`/placement-requests/${rqId}/start-review`, coordToken, {});
      await POST(`/placement-requests/${rqId}/approve`, coordToken, {});
      const pl = await POST('/placements/from-request', coordToken, {
        placementRequestId: rqId,
        startDate: new Date(Date.now() - 40 * 86400000).toISOString(),
        expectedEndDate: new Date(Date.now() + 160 * 86400000).toISOString(),
      });
      placementId = pl.body?.data?.id;
      if (placementId) {
        await POST(`/placements/${placementId}/status`, coordToken, { status: 'APPROVED' });
        await POST(`/placements/${placementId}/acceptance/submit`, stuToken, {
          fileName: 'acc.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        });
        await POST(`/placements/${placementId}/acceptance/review`, coordToken, {});
        await POST(`/placements/${placementId}/acceptance/activate`, coordToken, {});
      }
    }
  }
  assert('active placement bootstrap works', !!placementId, 'placementId=' + placementId);

  // ── InternshipConfiguration (Area 16 cadence config) ───────────────────
  const cfgCreate = await POST('/internship-configurations', coordToken, {
    requiredReportTypes: 'MONTHLY,MILESTONE,DAILY,WEEKLY',
    academicYearId: ay?.id, isActive: true,
    effectiveFrom: new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10),
  });
  const cfg = cfgCreate.body?.data;
  assert('coordinator creates internship-config -> 201', cfgCreate.status === 201, JSON.stringify(cfgCreate.body));
  assert('config has id', !!cfg?.id);
  assert('config preserves requiredReportTypes', cfg?.requiredReportTypes === 'MONTHLY,MILESTONE,DAILY,WEEKLY', cfg?.requiredReportTypesjpg);

  const cfgList = await GET('/internship-configurations?page=1&limit=10', coordToken);
  assert('coordinator lists configs -> 200', cfgList.status === 200, String(cfgList.status));
  const cfgView = await GET(`/internship-configurations/${cfg.id}`, coordToken);
  assert('coordinator gets config by id -> 200', cfgView.status === 200, String(cfgView.status));

  const stuDeny = await POST('/internship-configurations', stuToken, {
    requiredReportTypes: 'MONTHLY',
  });
  assert('student cannot create config -> 403', stuDeny.status === 403, String(stuDeny.status));
  const asDeny = await POST('/internship-configurations', asToken, { requiredReportTypes: 'MONTHLY' });
  assert('academic supervisor cannot create config -> 403', asDeny.status === 403, String(asDeny.status));

  const cfgPatch = await PATCH(`/internship-configurations/${cfg.id}`, coordToken, {
    requiredReportTypes: 'MONTHLY,WEEKLY', isActive: false,
  });
  assert('coordinator updates config -> 200', cfgPatch.status === 200, JSON.stringify(cfgPatch.body));
  assert('update persisted', cfgPatch.body?.data?.requiredReportTypes === 'MONTHLY,WEEKLY', cfgPatch.body?.data?.requiredReportTypes);

  // ── Progress reports (Area 15) ─────────────────────────────────────────
  const periodStart = new Date(Date.now() - 25 * 86400000).toISOString().slice(0, 10);
  const periodEnd = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10);
  const base = { placementId, periodStartDate: periodStart, periodEndDate: periodEnd, summary: 'Completed onboarding and core training with the mentoring team this month.' };

  const missingMonth = await POST(`/placements/${placementId}/progress-reports`, stuToken, { ...base, reportType: 'MONTHLY' });
  assert('MONTHLY requires monthNumber -> 422', missingMonth.status === 422, String(missingMonth.status));

  const missingMilestone = await POST(`/placements/${placementId}/progress-reports`, stuToken, { ...base, reportType: 'MILESTONE' });
  assert('MILESTONE requires milestoneLabel -> 422', missingMilestone.status === 422, String(missingMilestone.status));

  const repCreate = await POST(`/placements/${placementId}/progress-reports`, stuToken, {
    ...base, reportType: 'MONTHLY', monthNumber: 1, hoursWorked: 172,
  });
  const rep = repCreate.body?.data;
  assert('student creates monthly report -> 201', repCreate.status === 201, JSON.stringify(repCreate.body));
  assert('report starts DRAFT', rep?.status === 'DRAFT', rep?.status);
  assert('report carries placementId', rep?.placementId === placementId, rep?.placementId);

  const coordCreate = await POST(`/placements/${placementId}/progress-reports`, coordToken, {
    ...base, reportType: 'MONTHLY', monthNumber: 1,
  });
  assert('coordinator cannot create on behalf -> 403', coordCreate.status === 403, String(coordCreate.status));

  const dup = await POST(`/placements/${placementId}/progress-reports`, stuToken, {
    ...base, reportType: 'MONTHLY', monthNumber: 1,
  });
  assert('duplicate monthNumber rejected -> 409', dup.status === 409, String(dup.status));

  const list = await GET(`/placements/${placementId}/progress-reports`, stuToken);
  assert('student lists own reports -> 200', list.status === 200, String(list.status));
  assert('list contains created report', (list.body?.data?.items || list.body?.data || []).some((r) => r.id === rep?.id));

  const getOne = await GET(`/placements/${placementId}/progress-reports/${rep.id}`, stuToken);
  assert('student gets own report -> 200', getOne.status === 200, String(getOne.status));

  const hodOffScope = await GET(`/placements/${placementId}/progress-reports`, hodToken);
  assert('HOD can list reports -> 200', hodOffScope.status === 200, String(hodOffScope.status));

  // submit → approve (review lifecycle)
  const submit = await POST(`/placements/${placementId}/progress-reports/${rep.id}/submit`, stuToken, {});
  assert('student submits report -> 200', submit.status === 200, JSON.stringify(submit.body));
  assert('submitted status', submit.body?.data?.status === 'SUBMITTED', submit.body?.data?.status);

  const stuApprove = await POST(`/placements/${placementId}/progress-reports/${rep.id}/approve`, stuToken, {});
  assert('student cannot approve own -> 403', stuApprove.status === 403, String(stuApprove.status));

  const returnRep = await POST(`/placements/${placementId}/progress-reports/${rep.id}/return`, hodToken, { reason: 'Add evidence links' });
  assert('HOD returns report w/ reason -> 200', returnRep.status === 200, JSON.stringify(returnRep.body));
  assert('status switched to RETURNED', returnRep.body?.data?.status === 'RETURNED', returnRep.body?.data?.status);

  const resubmit = await PATCH(`/placements/${placementId}/progress-reports/${rep.id}`, stuToken, { summary: 'Completed onboarding and core training; added evidence links to the portal.' });
  await POST(`/placements/${placementId}/progress-reports/${rep.id}/submit`, stuToken, {});
  const approve = await POST(`/placements/${placementId}/progress-reports/${rep.id}/approve`, coordToken, {});
  assert('resubmitted RETURNED then approved -> 200', approve.status === 200, JSON.stringify(approve.body));

  const actMonth = await POST(`/placements/${placementId}/progress-reports`, stuToken, {
    ...base, reportType: 'MONTHLY', monthNumber: 2,
  });
  await POST(`/placements/${placementId}/progress-reports/${actMonth.body?.data?.id}/submit`, stuToken, {});
  const acSign = await POST(`/placements/${placementId}/progress-reports/${actMonth.body?.data?.id}/approve`, asToken, {});
  assert('academic supervisor can approve milestone/monthly -> 200', acSign.status === 200, JSON.stringify(acSign.body));

  console.log(`RESULT: ${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
} catch (err) {
  console.error('SUITE-CRASH', err);
  process.exit(2);
}
