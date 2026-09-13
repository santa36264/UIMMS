/**
 * Stage 16 — Notifications & Communication
 * Smoke / Security Test Suite
 *
 * Coverage (grouped):
 *   S  Setup (users, org, placements) (4)
 *   A  Workflow → notification creation & recipient correctness (10)
 *   B  Rejection flows + reason in message (4)
 *   C  Supervisor assignment + HOD department isolation (9)
 *   D  Weekly reports (3)
 *   E  Evaluations (4)
 *   F  Defense events + panel-only recipients (9)
 *   G  Final result emission + no duplication (4)
 *   H  Notifications API (auth, pagination, filters, IDOR, mass-assignment) (19)
 *   I  Duplicate / invalid retries never create notifications (4)
 *   J  Audit trail for read actions (3)
 *   K  Message hygiene — no secrets leaked (1)
 *
 *   Total: 74 assertions (incl. 4 setup assertions)
 *
 * Prerequisites: server running at http://localhost:5000 (relaxed rate
 * limits), seeded DB. Usage: node tests/stage16-smoke.mjs
 */

import http from 'node:http';

const BASE = 'http://localhost:5000/api/v1';

function request(method, path, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${BASE}${path}`);
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const req = http.request(url, { method, headers, agent: false }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
      res.on('error', (e) => resolve({ status: 0, body: `RESET: ${e.message}` }));
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

const GET   = (p, t)     => request('GET',    p, { token: t });
const POST  = (p, t, b)  => request('POST',   p, { token: t, body: b });
const PATCH = (p, t, b)  => request('PATCH',  p, { token: t, body: b });

let passed = 0;
let failed = 0;
const failures = [];

function assert(label, condition, detail = '') {
  if (condition) {
    passed++;
    console.log(`  PASS  ${label}`);
  } else {
    failed++;
    failures.push({ label, detail });
    console.log(`  FAIL  ${label}  ${detail}`);
  }
}

// ── notification helpers ──────────────────────────────────────────────────────

async function listOf(token, qs) {
  const res = await GET(`/notifications?${qs}`, token);
  return res.status === 200 ? (res.body?.data || []) : null;
}

async function countType(token, type) {
  const items = await listOf(token, `type=${type}&limit=100`);
  return items === null ? -1 : items.length;
}

// ── cleanup tracking ─────────────────────────────────────────────────────────
const cleanup = {
  users: [], organizations: [], placements: [], hodProfiles: [],
  defenseSessions: [], gradeConfigurations: [],
};

async function doCleanup(prisma) {
  console.log('\nCleaning up Stage 16 test data...');
  try {
    if (cleanup.gradeConfigurations.length) {
      await prisma.gradeConfiguration.deleteMany({ where: { id: { in: cleanup.gradeConfigurations } } });
    }
    if (cleanup.defenseSessions.length) {
      await prisma.defenseSession.deleteMany({ where: { id: { in: cleanup.defenseSessions } } });
    }
    if (cleanup.placements.length) {
      await prisma.placement.deleteMany({ where: { id: { in: cleanup.placements } } });
    }
    if (cleanup.hodProfiles.length)
      await prisma.hodProfile.deleteMany({ where: { id: { in: cleanup.hodProfiles } } });
    await prisma.placementRequest.deleteMany({ where: { student: { userId: { in: cleanup.users } } } });
    await prisma.academicSupervisorProfile.deleteMany({ where: { userId: { in: cleanup.users } } });
    await prisma.companySupervisorProfile.deleteMany({ where: { userId: { in: cleanup.users } } });
    await prisma.studentProfile.deleteMany({ where: { userId: { in: cleanup.users } } });
    if (cleanup.organizations.length)
      await prisma.organization.deleteMany({ where: { id: { in: cleanup.organizations } } });
    await prisma.auditLog.deleteMany({ where: { userId: { in: cleanup.users } } });
    await prisma.userRoleAssignment.deleteMany({ where: { userId: { in: cleanup.users } } });
    await prisma.user.deleteMany({ where: { id: { in: cleanup.users } } });
    console.log('Cleanup done.');
  } catch (e) {
    console.log('Cleanup warning:', e.message);
  }
}

// ── placement bootstrap ───────────────────────────────────────────────────────

async function createActivePlacement(prisma, { coordinator, student, org, academicYear, department, studentToken, coordToken }) {
  let profile = await prisma.studentProfile.findFirst({ where: { userId: student.id } });
  if (!profile) {
    profile = await prisma.studentProfile.create({
      data: {
        userId: student.id,
        studentId: `STU-S16-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        departmentId: department.id,
        programName: 'Computer Engineering',
        academicLevel: 'YEAR_4',
      },
    });
  }

  const reqRes = await POST('/placement-requests', studentToken, {
    academicYearId: academicYear.id,
    departmentId: department.id,
    organizationId: org.id,
  });
  const requestId = reqRes.body?.data?.id;
  if (!requestId) return null;

  await POST(`/placement-requests/${requestId}/submit`, studentToken, {});
  await POST(`/placement-requests/${requestId}/start-review`, coordToken, {});
  await POST(`/placement-requests/${requestId}/approve`, coordToken, {});

  const createRes = await POST('/placements/from-request', coordToken, {
    placementRequestId: requestId,
    startDate: new Date(Date.now() - 14 * 86400000).toISOString(),
    expectedEndDate: new Date(Date.now() + 106 * 86400000).toISOString(),
  });
  const placementId = createRes.body?.data?.id;
  if (!placementId) return null;
  cleanup.placements.push(placementId);

  await POST(`/placements/${placementId}/status`, coordToken, { status: 'UNDER_REVIEW' });
  await POST(`/placements/${placementId}/status`, coordToken, { status: 'APPROVED' });
  await POST(`/placements/${placementId}/support-letter`, coordToken, {});
  const letter = await prisma.supportLetter.findFirst({ where: { placementId } });
  if (letter) await prisma.supportLetter.delete({ where: { id: letter.id } });

  await POST(`/placements/${placementId}/acceptance`, studentToken, {
    fileName: `acc-s16-${placementId}.pdf`,
    mimeType: 'application/pdf',
    fileSize: 1024,
  });
  await POST(`/placements/${placementId}/acceptance/review`, coordToken, {});
  await POST(`/placements/${placementId}/acceptance/verify`, coordToken, {});
  const act = await POST(`/placements/${placementId}/acceptance/activate`, coordToken, {});
  if (act.body?.data?.status !== 'ACTIVE') return null;

  return { placementId, profile };
}

// ── helpers ──────────────────────────────────────────────────────────────────

function buildScoresForTotal(criteria, target) {
  const scores = [];
  let remaining = target;
  for (let i = 0; i < criteria.length; i++) {
    const c = criteria[i];
    const s = i === criteria.length - 1 ? remaining : Math.min(c.maxScore, remaining);
    scores.push({ criterionId: c.id, score: s });
    remaining -= s;
  }
  return scores;
}

async function createPublishedEvaluation({ token, coordToken, placementId, evaluationType, template, scores }) {
  const created = await POST('/evaluations', token, {
    placementId, evaluationType, evaluationTemplateId: template.id, scores,
  });
  const id = created.body?.data?.id;
  if (!id) return null;
  await POST(`/evaluations/${id}/submit`, token, {});
  await POST(`/evaluations/${id}/review`, coordToken, {});
  await POST(`/evaluations/${id}/publish`, coordToken, {});
  return id;
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  const { PrismaClient } = await import('@prisma/client');
  const argon2 = (await import('argon2')).default;
  const prisma = new PrismaClient();

  try {
    console.log('\n=== STAGE 16 SMOKE TESTS — NOTIFICATIONS & COMMUNICATION ===\n');
    const ts = Date.now();
    const pw = 'TestPass123!';
    const hash = await argon2.hash(pw);

    const academicYear = await prisma.academicYear.findFirst({ where: { isActive: true } });
    const depts = await prisma.department.findMany({ where: { isActive: true }, take: 2 });
    if (!academicYear || depts.length < 2) {
      console.error('Need active academic year and ≥2 departments. Seeding required.');
      process.exit(1);
    }
    const deptA = depts[0];
    const deptB = depts[1];

    // ── Users ─────────────────────────────────────────────────────────────────
    const mkUser = (first, role) => prisma.user.create({
      data: {
        firstName: first, lastName: 'S16', email: `${first.toLowerCase()}-s16-${ts}@t.local`,
        passwordHash: hash,
        roleAssignments: { create: { role: { connect: { role } } } },
      },
    });

    const coordinator = await mkUser('Coord',  'COORDINATOR');
    const hodA        = await mkUser('HodA',   'HOD');
    const hodB        = await mkUser('HodB',   'HOD');
    const csUser      = await mkUser('CS',     'COMPANY_SUPERVISOR');
    const asUser      = await mkUser('AcSup',  'ACADEMIC_SUPERVISOR');
    const as2User     = await mkUser('AcSup2', 'ACADEMIC_SUPERVISOR');
    const studA       = await mkUser('StudA',  'STUDENT');
    const studB       = await mkUser('StudB',  'STUDENT');
    const studC       = await mkUser('StudC',  'STUDENT');

    cleanup.users.push(coordinator.id, hodA.id, hodB.id, csUser.id, asUser.id, as2User.id, studA.id, studB.id, studC.id);

    // ── Organization + profiles ───────────────────────────────────────────────
    const orgA = await prisma.organization.create({
      data: { name: `S16-OrgA-${ts}`, organizationType: 'COMPANY', city: 'Test', isActive: true },
    });
    cleanup.organizations.push(orgA.id);

    const hodProfileA = await prisma.hodProfile.create({ data: { userId: hodA.id, departmentId: deptA.id, isActive: true } });
    const hodProfileB = await prisma.hodProfile.create({ data: { userId: hodB.id, departmentId: deptB.id, isActive: true } });
    cleanup.hodProfiles.push(hodProfileA.id, hodProfileB.id);

    await prisma.companySupervisorProfile.create({
      data: { userId: csUser.id, organizationId: orgA.id, jobTitle: 'Manager', isActive: true },
    });

    const asProfile = await prisma.academicSupervisorProfile.create({
      data: { userId: asUser.id, departmentId: deptA.id, isActive: true },
    });
    await prisma.academicSupervisorProfile.create({
      data: { userId: as2User.id, departmentId: deptA.id, isActive: true },
    });

    const asBUser = await mkUser('AcSupB', 'ACADEMIC_SUPERVISOR');
    const asB2User = await mkUser('AcSupB2', 'ACADEMIC_SUPERVISOR');
    cleanup.users.push(asBUser.id, asB2User.id);
    const asBProfile = await prisma.academicSupervisorProfile.create({
      data: { userId: asBUser.id, departmentId: deptB.id, isActive: true },
    });
    const asB2Profile = await prisma.academicSupervisorProfile.create({
      data: { userId: asB2User.id, departmentId: deptB.id, isActive: true },
    });

    await prisma.studentProfile.create({
      data: {
        userId: studC.id,
        studentId: `STU-S16C-${ts}`,
        departmentId: deptA.id,
        programName: 'Computer Engineering',
        academicLevel: 'YEAR_4',
      },
    });

    // ── Logins ────────────────────────────────────────────────────────────────
    const login = async (u) =>
      (await POST('/auth/login', null, { email: u.email, password: pw })).body?.data?.accessToken;

    const coordToken = await login(coordinator);
    const hodAToken  = await login(hodA);
    const hodBToken  = await login(hodB);
    const csToken    = await login(csUser);
    const asToken    = await login(asUser);
    const as2Token   = await login(as2User);
    const asBToken   = await login(asBUser);
    const asB2Token  = await login(asB2User);
    const studAToken = await login(studA);
    const studBToken = await login(studB);
    const studCToken = await login(studC);

    if (!coordToken || !hodAToken || !hodBToken || !csToken || !asToken || !as2Token || !asBToken || !asB2Token || !studAToken || !studBToken || !studCToken) {
      console.error('Login failed. Aborting.');
      process.exit(1);
    }

    // ── Templates ─────────────────────────────────────────────────────────────
    const companyTmpls = (await GET('/evaluation-templates?evaluationType=COMPANY', coordToken)).body?.data || [];
    const academicTmpls = (await GET('/evaluation-templates?evaluationType=ACADEMIC', coordToken)).body?.data || [];
    const companyTemplate = companyTmpls.find((t) => t.name === 'Company Evaluation Template') || companyTmpls[0];
    const academicTemplate = academicTmpls.find((t) => t.name === 'Academic Evaluation Template') || academicTmpls[0];
    assert('S1: COMPANY evaluation template loaded', !!companyTemplate?.criteria?.length);
    assert('S2: ACADEMIC evaluation template loaded', !!academicTemplate?.criteria?.length);

    // ── Active placements (these emit workflow notifications along the way) ──
    console.log('\nSetting up active placements...');
    const pA = await createActivePlacement(prisma, {
      coordinator, student: studA, org: orgA, academicYear, department: deptA,
      studentToken: studAToken, coordToken,
    });
    assert('S3: Placement A (deptA) ACTIVE', !!pA?.placementId);
    if (!pA) { console.error('Placement A setup failed. Aborting.'); process.exit(1); }
    const placementAId = pA.placementId;

    const pB = await createActivePlacement(prisma, {
      coordinator, student: studB, org: orgA, academicYear, department: deptB,
      studentToken: studBToken, coordToken,
    });
    assert('S4: Placement B (deptB) ACTIVE', !!pB?.placementId);
    if (!pB) { console.error('Placement B setup failed. Aborting.'); process.exit(1); }
    const placementBId = pB.placementId;

    // =========================================================================
    // A. WORKFLOW → NOTIFICATION CREATION & RECIPIENT CORRECTNESS
    // =========================================================================
    console.log('\n--- A. WORKFLOW → NOTIFICATION CREATION ---');

    assert('A1: Coordinator receives PLACEMENT_REQUEST_SUBMITTED (placements A+B)',
      await countType(coordToken, 'PLACEMENT_REQUEST_SUBMITTED') >= 2);
    assert('A2: Student A receives PLACEMENT_REQUEST_APPROVED',
      (await countType(studAToken, 'PLACEMENT_REQUEST_APPROVED')) === 1);
    assert('A3: Student B receives PLACEMENT_REQUEST_APPROVED',
      (await countType(studBToken, 'PLACEMENT_REQUEST_APPROVED')) === 1);
    assert('A4: Student A receives SUPPORT_LETTER_GENERATED',
      (await countType(studAToken, 'SUPPORT_LETTER_GENERATED')) === 1);
    assert('A5: Coordinator receives ACCEPTANCE_SUBMITTED (placements A+B)',
      await countType(coordToken, 'ACCEPTANCE_SUBMITTED') >= 2);
    assert('A6: Student A receives ACCEPTANCE_VERIFIED',
      (await countType(studAToken, 'ACCEPTANCE_VERIFIED')) === 1);
    assert('A7: Student A receives PLACEMENT_ACTIVATED',
      (await countType(studAToken, 'PLACEMENT_ACTIVATED')) === 1);
    assert('A8: Company supervisor receives PLACEMENT_ACTIVATED (both orgA placements)',
      (await countType(csToken, 'PLACEMENT_ACTIVATED')) === 2);
    assert('A9: Company supervisor NOT notified of student-only approved event',
      (await countType(csToken, 'PLACEMENT_REQUEST_APPROVED')) === 0);
    assert('A10: HOD NOT notified of student/coordinator-only events',
      (await countType(hodAToken, 'PLACEMENT_REQUEST_APPROVED')) === 0 &&
      (await countType(hodAToken, 'SUPPORT_LETTER_GENERATED')) === 0);

    // =========================================================================
    // B. REJECTION FLOWS
    // =========================================================================
    console.log('\n--- B. REJECTION FLOWS ---');

    const reqC = await POST('/placement-requests', studCToken, {
      academicYearId: academicYear.id, departmentId: deptA.id, organizationId: orgA.id,
    });
    const reqCId = reqC.body?.data?.id;
    assert('B1: Student C request created', !!reqCId);
    await POST(`/placement-requests/${reqCId}/submit`, studCToken, {});
    assert('B2: Coordinator notified of Student C submission (3 total)',
      (await countType(coordToken, 'PLACEMENT_REQUEST_SUBMITTED')) === 3);
    await POST(`/placement-requests/${reqCId}/start-review`, coordToken, {});
    const rejectedC = await POST(`/placement-requests/${reqCId}/reject`, coordToken, {
      rejectionReason: 'Insufficient academic standing',
    });
    assert('B3: Request C rejected (203-check: transition accepted)',
      rejectedC.status === 200 || rejectedC.status === 203, JSON.stringify(rejectedC.body));
    const rejectItems = await listOf(studCToken, 'type=PLACEMENT_REQUEST_REJECTED&limit=100');
    assert('B4: Student C receives PLACEMENT_REQUEST_REJECTED with reason embedded',
      rejectItems?.length === 1 && /Insufficient academic standing/.test(rejectItems[0].message || ''));

    // =========================================================================
    // C. SUPERVISOR ASSIGNMENT + HOD DEPARTMENT ISOLATION
    // =========================================================================
    console.log('\n--- C. SUPERVISOR ASSIGNMENT + HOD ISOLATION ---');

    const propA = await POST('/supervisor-assignments', coordToken, {
      placementId: placementAId, academicSupervisorId: asProfile.id,
    });
    const propAId = propA.body?.data?.id;
    assert('C1: Proposal created on Placement A', !!propAId);
    assert('C2: HOD-A receives SUPERVISOR_ASSIGNMENT_PROPOSED (deptA)',
      (await countType(hodAToken, 'SUPERVISOR_ASSIGNMENT_PROPOSED')) === 1);
    assert('C3: HOD-B receives NO proposal for deptA placement',
      (await countType(hodBToken, 'SUPERVISOR_ASSIGNMENT_PROPOSED')) === 0);

    await POST(`/supervisor-assignments/${propAId}/approve`, hodAToken, {});
    assert('C4: Student A receives SUPERVISOR_ASSIGNMENT_APPROVED',
      (await countType(studAToken, 'SUPERVISOR_ASSIGNMENT_APPROVED')) === 1);
    assert('C5: Academic supervisor receives SUPERVISOR_ASSIGNMENT_APPROVED (their assignment)',
      (await countType(asToken, 'SUPERVISOR_ASSIGNMENT_APPROVED')) === 1);

    // Placement B (deptB) → propose → reject
    const hodARejectedBefore = await countType(hodAToken, 'SUPERVISOR_ASSIGNMENT_REJECTED');
    const propB = await POST('/supervisor-assignments', coordToken, {
      placementId: placementBId, academicSupervisorId: asBProfile.id,
    });
    const propBId = propB.body?.data?.id;
    assert('C6: Proposal created on Placement B', !!propBId);
    assert('C7: HOD-B receives proposal for deptB placement, HOD-A unknown to it',
      (await countType(hodBToken, 'SUPERVISOR_ASSIGNMENT_PROPOSED')) === 1 &&
      (await countType(hodAToken, 'SUPERVISOR_ASSIGNMENT_REJECTED')) === hodARejectedBefore);
    await POST(`/supervisor-assignments/${propBId}/reject`, hodBToken, { reason: 'Too many supervised students' });
    assert('C8: Coordinator receives SUPERVISOR_ASSIGNMENT_REJECTED',
      (await countType(coordToken, 'SUPERVISOR_ASSIGNMENT_REJECTED')) === 1);

    // Placement B → propose again → HOD-B adjust to a different (deptB) supervisor
    const propB2 = await POST('/supervisor-assignments', coordToken, {
      placementId: placementBId, academicSupervisorId: asBProfile.id,
    });
    const propB2Id = propB2.body?.data?.id;
    await POST(`/supervisor-assignments/${propB2Id}/adjust`, hodBToken, { academicSupervisorId: asB2Profile.id });
    assert('C9: Student B + new supervisor receive SUPERVISOR_ASSIGNMENT_ADJUSTED',
      (await countType(studBToken, 'SUPERVISOR_ASSIGNMENT_ADJUSTED')) === 1 &&
      (await countType(asB2Token, 'SUPERVISOR_ASSIGNMENT_ADJUSTED')) === 1);

    // =========================================================================
    // D. WEEKLY REPORTS
    // =========================================================================
    console.log('\n--- D. WEEKLY REPORTS ---');

    const week = (n) => ({
      placementId: placementAId,
      weekNumber: n,
      weekStartDate: new Date(Date.now() - (7 - n * 7) * 86400000).toISOString().slice(0, 10),
      weekEndDate: new Date(Date.now() + n * 7 * 86400000).toISOString().slice(0, 10),
      summary: `Week ${n} work summary`,
    });

    const wr1 = await POST('/weekly-reports', studAToken, week(1));
    const wr1Id = wr1.body?.data?.id;
    await POST(`/weekly-reports/${wr1Id}/submit`, studAToken, {});
    assert('D1: Company supervisor receives WEEKLY_REPORT_SUBMITTED',
      (await countType(csToken, 'WEEKLY_REPORT_SUBMITTED')) === 1);
    await POST(`/weekly-reports/${wr1Id}/approve`, csToken, {});
    assert('D2: Student A receives WEEKLY_REPORT_APPROVED',
      (await countType(studAToken, 'WEEKLY_REPORT_APPROVED')) === 1);

    const wr2 = await POST('/weekly-reports', studAToken, week(2));
    const wr2Id = wr2.body?.data?.id;
    await POST(`/weekly-reports/${wr2Id}/submit`, studAToken, {});
    await POST(`/weekly-reports/${wr2Id}/return`, csToken, { reason: 'Missing sign-off' });
    assert('D3: Student A receives WEEKLY_REPORT_RETURNED',
      (await countType(studAToken, 'WEEKLY_REPORT_RETURNED')) === 1);

    // =========================================================================
    // E. EVALUATIONS
    // =========================================================================
    console.log('\n--- E. EVALUATIONS ---');

    const evalCompanyA = await createPublishedEvaluation({
      token: csToken, coordToken, placementId: placementAId, evaluationType: 'COMPANY',
      template: companyTemplate, scores: buildScoresForTotal(companyTemplate.criteria, 85),
    });
    const evalAcademicA = await createPublishedEvaluation({
      token: asToken, coordToken, placementId: placementAId, evaluationType: 'ACADEMIC',
      template: academicTemplate, scores: buildScoresForTotal(academicTemplate.criteria, 77.5),
    });
    assert('E1: COMPANY + ACADEMIC evaluations published', !!(evalCompanyA && evalAcademicA));
    assert('E2: Coordinator receives EVALUATION_SUBMITTED for both',
      (await countType(coordToken, 'EVALUATION_SUBMITTED')) >= 2);
    assert('E3: Student A receives EVALUATION_PUBLISHED for both',
      (await countType(studAToken, 'EVALUATION_PUBLISHED')) === 2);
    assert('E4: Company supervisor NOT notified of published evaluation (student-only)',
      (await countType(csToken, 'EVALUATION_PUBLISHED')) === 0);

    // =========================================================================
    // F. DEFENSE EVENTS + PANEL-ONLY RECIPIENTS
    // =========================================================================
    console.log('\n--- F. DEFENSE EVENTS ---');

    async function createSession(token, dept) {
      const s = await POST('/defense-sessions', token, {
        academicYearId: academicYear.id,
        departmentId: dept.id,
        defenseDate: new Date(Date.now() + 20 * 86400000).toISOString(),
        location: 'Defense Hall',
        maxScore: 100,
      });
      const id = s.body?.data?.id;
      if (id) cleanup.defenseSessions.push(id);
      return id;
    }

    // Session 1 (deptA): scheduled → panel(asUser) → score(placementA) → completed
    const sess1 = await createSession(hodAToken, deptA);
    await POST(`/defense-sessions/${sess1}/panel-members`, hodAToken, { userId: asUser.id, role: 'MEMBER' });
    await POST(`/defense-sessions/${sess1}/scores`, asToken, { placementId: placementAId, score: 80 });
    await POST(`/defense-sessions/${sess1}/start`, hodAToken, {});
    await POST(`/defense-sessions/${sess1}/complete`, hodAToken, {});

    // Session 2 (deptA): scheduled → panel(asUser) → updated → score → cancelled
    const sess2 = await createSession(hodAToken, deptA);
    await POST(`/defense-sessions/${sess2}/panel-members`, hodAToken, { userId: asUser.id, role: 'MEMBER' });
    await PATCH(`/defense-sessions/${sess2}`, hodAToken, { location: 'Room 7' });
    await POST(`/defense-sessions/${sess2}/scores`, asToken, { placementId: placementAId, score: 90 });
    await POST(`/defense-sessions/${sess2}/cancel`, hodAToken, {});

    assert('F1: HOD-A receives DEFENSE_SCHEDULED for both deptA sessions',
      (await countType(hodAToken, 'DEFENSE_SCHEDULED')) === 2);
    const hodBDefenseBefore = await countType(hodBToken, 'DEFENSE_SCHEDULED');
    assert('F2: HOD-B receives no deptA defense notifications',
      hodBDefenseBefore === 0);

    // Session 3 (deptB): created by HOD-B → HOD-B notified, HOD-A untouched
    const sess3 = await createSession(hodBToken, deptB);
    assert('F3: deptB session scheduled', !!sess3);
    assert('F4: HOD-B now notified, HOD-A count unchanged',
      (await countType(hodBToken, 'DEFENSE_SCHEDULED')) === 1 &&
      (await countType(hodAToken, 'DEFENSE_SCHEDULED')) === 2);

    assert('F5: Panel member receives DEFENSE_PANEL_MEMBER_ADDED (both deptA sessions)',
      (await countType(asToken, 'DEFENSE_PANEL_MEMBER_ADDED')) === 2);
    assert('F6: Panel member receives DEFENSE_UPDATED',
      (await countType(asToken, 'DEFENSE_UPDATED')) === 1);
    assert('F7: Scored student receives DEFENSE_COMPLETED',
      (await countType(studAToken, 'DEFENSE_COMPLETED')) === 1);
    assert('F8: Panel member + scored student receive DEFENSE_CANCELLED',
      (await countType(asToken, 'DEFENSE_CANCELLED')) === 1 &&
      (await countType(studAToken, 'DEFENSE_CANCELLED')) === 1);
    assert('F9: Student NOT notified of scheduling/update (HOD/panel-only)',
      (await countType(studAToken, 'DEFENSE_SCHEDULED')) === 0 &&
      (await countType(studAToken, 'DEFENSE_UPDATED')) === 0);

    // =========================================================================
    // G. FINAL RESULT — emission + duplication guard
    // =========================================================================
    console.log('\n--- G. FINAL RESULT ---');

    const cfg = await prisma.gradeConfiguration.create({
      data: {
        name: `Stage16 Config ${ts}`,
        companyWeight: 0.5, academicWeight: 0.3, defenseWeight: 0.2,
        minimumPassScore: 60, isActive: true,
        effectiveFrom: new Date(Date.now() - 30 * 86400000),
        effectiveTo: new Date(Date.now() + 365 * 86400000),
      },
    });
    cleanup.gradeConfigurations.push(cfg.id);

    const calc1 = await POST(`/placements/${placementAId}/final-result/calculate`, coordToken, {});
    assert('G1: Final result calculated (201)',
      calc1.status === 201 || calc1.status === 200, JSON.stringify(calc1.body));
    assert('G2: Student A receives FINAL_RESULT_CALCULATED (once)',
      (await countType(studAToken, 'FINAL_RESULT_CALCULATED')) === 1);
    const calc2 = await POST(`/placements/${placementAId}/final-result/calculate`, coordToken, {});
    assert('G3: Recalculation succeeds but does NOT duplicate notification',
      (calc2.status === 201 || calc2.status === 200) &&
      (await countType(studAToken, 'FINAL_RESULT_CALCULATED')) === 1);
    assert('G4: Coordinator NOT notified of final result (student-only)',
      (await countType(coordToken, 'FINAL_RESULT_CALCULATED')) === 0 &&
      (await countType(csToken, 'FINAL_RESULT_CALCULATED')) === 0);

    // =========================================================================
    // H. NOTIFICATIONS API — auth, pagination, filters, IDOR, mass-assignment
    // =========================================================================
    console.log('\n--- H. NOTIFICATIONS API ---');

    assert('H1: Unauthenticated list → 401', (await GET('/notifications', null)).status === 401);
    assert('H2: Unauthenticated read/mark → 401',
      (await GET('/notifications/00000000-0000-0000-0000-000000000000', null)).status === 401 &&
      (await PATCH('/notifications/00000000-0000-0000-0000-000000000000/read', null, {})).status === 401 &&
      (await PATCH('/notifications/read-all', null, {})).status === 401);

    const listRes = await GET('/notifications?page=1&limit=3', studAToken);
    assert('H3: Pagination honored ({items, meta})',
      listRes.status === 200 && listRes.body?.data?.length <= 3 &&
      listRes.body?.meta?.total > 3 && listRes.body?.meta?.page === 1,
      JSON.stringify(listRes.body));

    const unreadRes = await GET('/notifications?isRead=false&limit=100', studAToken);
    assert('H4: isRead=false filter returns only unread',
      unreadRes.status === 200 && unreadRes.body?.data?.length > 0 &&
      unreadRes.body?.data?.every((n) => n.isRead === false));
    const readRes = await GET('/notifications?isRead=true&limit=100', studAToken);
    assert('H5: isRead=true filter empty before any marking',
      readRes.status === 200 && readRes.body?.data?.length === 0);

    const typedRes = await GET('/notifications?type=PLACEMENT_ACTIVATED&limit=100', studAToken);
    assert('H6: type filter narrows to the requested type',
      typedRes.status === 200 && typedRes.body?.data?.length === 1 &&
      typedRes.body?.data?.every((n) => n.type === 'PLACEMENT_ACTIVATED'));

    const myNotis = await listOf(studAToken, 'limit=100');
    const ownNotif = myNotis?.find((n) => n.type === 'SUPPORT_LETTER_GENERATED');
    assert('H7: GET /:id own notification → 200 with matching id/type',
      ownNotif && (await GET(`/notifications/${ownNotif.id}`, studAToken)).body?.data?.id === ownNotif.id);

    const anotherNotif = (await listOf(studBToken, 'limit=100'))?.[0];
    assert('H8: GET other user\'s notification → 404 (no existence leak)',
      anotherNotif && (await GET(`/notifications/${anotherNotif.id}`, studAToken)).status === 404);

    const forged = '11111111-2222-4333-8444-555555555555';
    assert('H9: Nonexistent notification → 404',
      (await GET(`/notifications/${forged}`, studAToken)).status === 404);
    assert('H10: Malformed id → 422', (await GET('/notifications/not-a-uuid', studAToken)).status === 422);

    const markRes = await PATCH(`/notifications/${ownNotif.id}/read`, studAToken, {});
    assert('H11: PATCH /:id/read marks own notification read',
      markRes.status === 200 && markRes.body?.data?.isRead === true &&
      !!markRes.body?.data?.readAt, JSON.stringify(markRes.body));

    const detail1 = (await GET(`/notifications/${ownNotif.id}`, studAToken)).body?.data;
    const mark2 = await PATCH(`/notifications/${ownNotif.id}/read`, studAToken, {});
    const detail2 = (await GET(`/notifications/${ownNotif.id}`, studAToken)).body?.data;
    assert('H12: Re-mark is idempotent (200, content unchanged)',
      mark2.status === 200 && detail2?.isRead === true &&
      detail1?.title === detail2?.title && detail1?.message === detail2?.message);

    const markOther = await PATCH(`/notifications/${anotherNotif.id}/read`, studAToken, {});
    assert('H13: Mark another user\'s notification read → 404',
      markOther.status === 404);

    assert('H14: Mass-assignment / empty-body enforcement (422)',
      (await PATCH(`/notifications/${ownNotif.id}/read`, studAToken, { userId: coordinator.id })).status === 422 &&
      (await PATCH(`/notifications/${ownNotif.id}/read`, studAToken, { type: 'HACKED' })).status === 422 &&
      (await PATCH(`/notifications/${ownNotif.id}/read`, studAToken, { isRead: false })).status === 422);

    const readAll = await PATCH('/notifications/read-all', studAToken, {});
    assert('H15: PATCH /read-all returns count and clears unread',
      readAll.status === 200 && readAll.body?.data?.updated >= 1,
      JSON.stringify(readAll.body));
    const afterAll = await GET('/notifications?isRead=false&limit=100', studAToken);
    assert('H16: No unread notifications remain after read-all',
      afterAll.status === 200 && afterAll.body?.data?.length === 0);

    // New event after read-all → unread returns to 1
    const wr3 = await POST('/weekly-reports', studAToken, week(3));
    const wr3Id = wr3.body?.data?.id;
    await POST(`/weekly-reports/${wr3Id}/submit`, studAToken, {});
    await POST(`/weekly-reports/${wr3Id}/return`, csToken, { reason: 'Needs revision' });
    const unreadNew = await GET('/notifications?isRead=false&limit=100', studAToken);
    assert('H17: New event produces exactly one new unread notification',
      unreadNew.status === 200 && unreadNew.body?.data?.length === 1 &&
      unreadNew.body?.data?.[0]?.type === 'WEEKLY_REPORT_RETURNED');

    assert('H18: No client-created notification endpoint (POST → 404)',
      (await POST('/notifications', studAToken, { title: 'x', message: 'y', type: 'Z' })).status === 404);
    // '/read-all' must never be captured by GET/:id (would resolve via uuid check only)
    assert('H19: /read-all distinct from /:id (GET /read-all → 422)',
      (await GET('/notifications/read-all', studAToken)).status === 422);

    // =========================================================================
    // I. DUPLICATE / INVALID RETRIES NEVER CREATE NOTIFICATIONS
    // =========================================================================
    console.log('\n--- I. DUPLICATION GUARD ---');

    const reqA = await prisma.placementRequest.findFirst({
      where: { student: { userId: studA.id } },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    const reqAId = reqA?.id;
    const approvedBefore = await countType(studAToken, 'PLACEMENT_REQUEST_APPROVED');
    if (reqAId) {
      const reApprove = await POST(`/placement-requests/${reqAId}/approve`, coordToken, {});
      assert('I1: Re-approving an approved request rejected (409)',
        reApprove.status === 409, JSON.stringify(reApprove.body));
    }
    assert('I2: No new PLACEMENT_REQUEST_APPROVED notification from failed retry',
      (await countType(studAToken, 'PLACEMENT_REQUEST_APPROVED')) === approvedBefore);

    const apprBefore = await countType(studAToken, 'WEEKLY_REPORT_APPROVED');
    const reSubmit = await POST(`/weekly-reports/${wr1Id}/submit`, studAToken, {});
    assert('I3: Re-submitting an APPROVED report is rejected',
      reSubmit.status === 422 || reSubmit.status === 409, JSON.stringify(reSubmit.body));
    assert('I4: No new WEEKLY_REPORT_APPROVED notification from failed retry',
      (await countType(studAToken, 'WEEKLY_REPORT_APPROVED')) === apprBefore);

    // =========================================================================
    // J. AUDIT TRAIL
    // =========================================================================
    console.log('\n--- J. AUDIT TRAIL ---');

    const auditRead = await prisma.auditLog.findFirst({
      where: { userId: studA.id, action: 'NOTIFICATION_READ', entityId: ownNotif.id },
    });
    assert('J1: NOTIFICATION_READ audit row recorded for the marked notification',
      !!auditRead, `action=${auditRead?.action}`);
    const auditAll = await prisma.auditLog.findFirst({
      where: { userId: studA.id, action: 'NOTIFICATION_READ_ALL' },
      orderBy: { createdAt: 'desc' },
    });
    assert('J2: NOTIFICATION_READ_ALL audit row recorded on read-all',
      !!auditAll);
    const dbUnread = await prisma.notification.count({
      where: { userId: studA.id, isRead: false },
    });
    assert('J3: DB read-state consistent with API (exactly one unread: week-3 return)',
      dbUnread === 1, `dbUnread=${dbUnread}`);

    // =========================================================================
    // K. MESSAGE HYGIENE
    // =========================================================================
    console.log('\n--- K. MESSAGE HYGIENE ---');

    const hex64 = /([0-9a-f]{64})/i;
    const myAll = await listOf(studAToken, 'limit=100');
    const secretLeak = (myAll || []).find((n) => hex64.test(n.message || ''));
    assert('K1: No 64-hex secret/token patterns in notification messages',
      !secretLeak, secretLeak ? secretLeak.message : 'none');

  } catch (err) {
    console.error('FATAL ERROR:', err);
    failed++;
  } finally {
    const { PrismaClient } = await import('@prisma/client');
    const prisma2 = new PrismaClient();
    await doCleanup(prisma2);
    await prisma2.$disconnect();
  }

  console.log(`\n=== STAGE 16 RESULTS: ${passed} passed, ${failed} failed ===`);
  if (failures.length) {
    console.log('\nFailures:');
    for (const f of failures) console.log(`  - ${f.label}  ${f.detail}`);
  }
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('Unhandled error:', err);
  process.exit(1);
});