/**
 * Stage 15 — Final Grade Aggregation & Final Results
 * Smoke / Security Test Suite
 *
 * Coverage (grouped):
 *   S  Setup (placements, assignments, evaluations, defense, config)
 *   A  Authentication (4)
 *   B  Config-driven policy — no hard-coded 40/20/40 (5)
 *   C  Component validation — missing/unpublished inputs rejected (2)
 *   D  Calculation — deterministic formula, idempotency, boundaries (14)
 *   E  Mass assignment — client cannot set scores/weights/grade/approver (6)
 *   F  Read scoping — student / company / academic / HOD (15)
 *   G  Write scope — who may calculate (9)
 *   H  Approved-overwrite guard (3)
 *   I  Weight-integrity validation (2)
 *   J  Regression (6)
 *
 *   Total: 79 assertions (incl. 13 setup assertions)
 *
 * Prerequisites: server running at http://localhost:5000, seeded DB.
 * Usage: node tests/stage15-smoke.mjs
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

const GET  = (p, t)    => request('GET',   p, { token: t });
const POST = (p, t, b) => request('POST',  p, { token: t, body: b });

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

// ── cleanup tracking ─────────────────────────────────────────────────────────
const cleanup = {
  users: [], organizations: [], placements: [], hodProfiles: [],
  defenseSessions: [], gradeConfigurations: [],
};

async function doCleanup(prisma) {
  console.log('\nCleaning up Stage 15 test data...');
  try {
    if (cleanup.gradeConfigurations.length) {
      await prisma.gradeConfiguration.deleteMany({ where: { id: { in: cleanup.gradeConfigurations } } });
    }
    if (cleanup.defenseSessions.length) {
      await prisma.defenseScore.deleteMany({ where: { defenseSessionId: { in: cleanup.defenseSessions } } });
      await prisma.defensePanelMember.deleteMany({ where: { defenseSessionId: { in: cleanup.defenseSessions } } });
      await prisma.defenseSession.deleteMany({ where: { id: { in: cleanup.defenseSessions } } });
    }
    if (cleanup.placements.length) {
      await prisma.supervisorAssignment.deleteMany({ where: { placementId: { in: cleanup.placements } } });
      await prisma.supportLetter.deleteMany({ where: { placementId: { in: cleanup.placements } } });
      await prisma.placementStatusHistory.deleteMany({ where: { placementId: { in: cleanup.placements } } });
      await prisma.finalResult.deleteMany({ where: { placementId: { in: cleanup.placements } } });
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
        studentId: `STU-S15-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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
    fileName: `acc-s15-${placementId}.pdf`,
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

async function assignSupervisor(coordToken, hodToken, placementId, academicSupervisorId) {
  const propRes = await POST('/supervisor-assignments', coordToken, {
    placementId, academicSupervisorId,
  });
  const id = propRes.body?.data?.id;
  if (id) await POST(`/supervisor-assignments/${id}/approve`, hodToken, {});
  return id;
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

async function setupCompletedDefense({ managerToken, academicYear, department, panel, scores, placementId }) {
  const sessionRes = await POST('/defense-sessions', managerToken, {
    academicYearId: academicYear.id,
    departmentId: department.id,
    defenseDate: new Date(Date.now() + 20 * 86400000).toISOString(),
    location: 'Defense Hall',
    maxScore: 100,
  });
  const sessionId = sessionRes.body?.data?.id;
  if (!sessionId) return null;
  cleanup.defenseSessions.push(sessionId);

  for (const m of panel) {
    await POST(`/defense-sessions/${sessionId}/panel-members`, managerToken, {
      userId: m.userId, role: m.role || 'MEMBER',
    });
  }
  for (const s of scores) {
    await POST(`/defense-sessions/${sessionId}/scores`, s.token, { placementId, score: s.score });
  }
  const started = await POST(`/defense-sessions/${sessionId}/start`, managerToken, {});
  const completed = await POST(`/defense-sessions/${sessionId}/complete`, managerToken, {});
  return completed.body?.data?.status === 'COMPLETED' ? sessionId : null;
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  const { PrismaClient } = await import('@prisma/client');
  const argon2 = (await import('argon2')).default;
  const prisma = new PrismaClient();

  try {
    console.log('\n=== STAGE 15 SMOKE TESTS — FINAL GRADE AGGREGATION ===\n');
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
        firstName: first, lastName: 'S15', email: `${first.toLowerCase()}-s15-${ts}@t.local`,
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
      data: { name: `S15-OrgA-${ts}`, organizationType: 'COMPANY', city: 'Test', isActive: true },
    });
    cleanup.organizations.push(orgA.id);

    const hodProfileA = await prisma.hodProfile.create({
      data: { userId: hodA.id, departmentId: deptA.id, isActive: true },
    });
    const hodProfileB = await prisma.hodProfile.create({
      data: { userId: hodB.id, departmentId: deptB.id, isActive: true },
    });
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

    // ── Logins ────────────────────────────────────────────────────────────────
    const login = async (u) =>
      (await POST('/auth/login', null, { email: u.email, password: pw })).body?.data?.accessToken;

    const coordToken = await login(coordinator);
    const hodAToken  = await login(hodA);
    const hodBToken  = await login(hodB);
    const csToken    = await login(csUser);
    const asToken    = await login(asUser);
    const as2Token   = await login(as2User);
    const studAToken = await login(studA);
    const studBToken = await login(studB);
    const studCToken = await login(studC);

    if (!coordToken || !hodAToken || !hodBToken || !csToken || !asToken || !as2Token || !studAToken || !studBToken || !studCToken) {
      console.error('Login failed. Aborting.');
      process.exit(1);
    }

    // ── Templates ─────────────────────────────────────────────────────────────
    const companyTmpls = (await GET('/evaluation-templates?evaluationType=COMPANY', coordToken)).body?.data || [];
    const academicTmpls = (await GET('/evaluation-templates?evaluationType=ACADEMIC', coordToken)).body?.data || [];
    const companyTemplate = companyTmpls.find((t) => t.name === 'Company Evaluation Template') || companyTmpls[0];
    const academicTemplate = academicTmpls.find((t) => t.name === 'Academic Evaluation Template') || academicTmpls[0];
    assert('Setup: COMPANY evaluation template loaded', !!companyTemplate?.criteria?.length);
    assert('Setup: ACADEMIC evaluation template loaded', !!academicTemplate?.criteria?.length);

    // ── Active placements ─────────────────────────────────────────────────────
    console.log('\nSetting up active placements...');
    const pA = await createActivePlacement(prisma, {
      coordinator, student: studA, org: orgA, academicYear, department: deptA,
      studentToken: studAToken, coordToken,
    });
    assert('Setup: Placement A (deptA) ACTIVE', !!pA?.placementId);
    if (!pA) { console.error('Placement A setup failed. Aborting.'); process.exit(1); }
    const placementAId = pA.placementId;

    const pB = await createActivePlacement(prisma, {
      coordinator, student: studB, org: orgA, academicYear, department: deptB,
      studentToken: studBToken, coordToken,
    });
    assert('Setup: Placement B (deptB) ACTIVE', !!pB?.placementId);
    if (!pB) { console.error('Placement B setup failed. Aborting.'); process.exit(1); }
    const placementBId = pB.placementId;

    const pC = await createActivePlacement(prisma, {
      coordinator, student: studC, org: orgA, academicYear, department: deptA,
      studentToken: studCToken, coordToken,
    });
    assert('Setup: Placement C (deptA) ACTIVE', !!pC?.placementId);
    if (!pC) { console.error('Placement C setup failed. Aborting.'); process.exit(1); }
    const placementCId = pC.placementId;

    // A non-ACTIVE placement for the eligibility-rejection test
    const rejectedPlacement = await prisma.placement.create({
      data: {
        studentId: pA.profile.id,
        organizationId: orgA.id,
        academicYearId: academicYear.id,
        departmentId: deptA.id,
        status: 'REQUESTED',
        startDate: new Date(),
        expectedEndDate: new Date(Date.now() + 90 * 86400000),
      },
    });
    cleanup.placements.push(rejectedPlacement.id);

    // ── Supervisor assignments (academic) ─────────────────────────────────────
    const assignA = await assignSupervisor(coordToken, hodAToken, placementAId, asProfile.id);
    assert('Setup: Academic supervisor assigned + approved for Placement A', !!assignA);
    const assignC = await assignSupervisor(coordToken, hodAToken, placementCId, asProfile.id);
    assert('Setup: Academic supervisor assigned + approved for Placement C', !!assignC);

    // ── Evaluations ───────────────────────────────────────────────────────────
    const evalCompanyA = await createPublishedEvaluation({
      token: csToken, coordToken, placementId: placementAId, evaluationType: 'COMPANY',
      template: companyTemplate, scores: buildScoresForTotal(companyTemplate.criteria, 85),
    });
    assert('Setup: COMPANY evaluation for A (85/100) PUBLISHED', !!evalCompanyA);

    const evalAcademicA = await createPublishedEvaluation({
      token: asToken, coordToken, placementId: placementAId, evaluationType: 'ACADEMIC',
      template: academicTemplate, scores: buildScoresForTotal(academicTemplate.criteria, 77.5),
    });
    assert('Setup: ACADEMIC evaluation for A (77.5/100) PUBLISHED', !!evalAcademicA);

    const evalCompanyC = await createPublishedEvaluation({
      token: csToken, coordToken, placementId: placementCId, evaluationType: 'COMPANY',
      template: companyTemplate, scores: buildScoresForTotal(companyTemplate.criteria, 100),
    });
    const evalAcademicC = await createPublishedEvaluation({
      token: asToken, coordToken, placementId: placementCId, evaluationType: 'ACADEMIC',
      template: academicTemplate, scores: buildScoresForTotal(academicTemplate.criteria, 100),
    });
    assert('Setup: COMPANY+ACADEMIC evaluations for C PUBLISHED (100/100)', !!(evalCompanyC && evalAcademicC));

    // Placement B: company evaluation left UNPUBLISHED (SUBMITTED) on purpose.
    const createdB = await POST('/evaluations', csToken, {
      placementId: placementBId, evaluationType: 'COMPANY', evaluationTemplateId: companyTemplate.id,
      scores: buildScoresForTotal(companyTemplate.criteria, 60),
    });
    const evalBId = createdB.body?.data?.id;
    if (evalBId) await POST(`/evaluations/${evalBId}/submit`, csToken, {});
    const evalBState = evalBId ? await prisma.evaluations.findUnique({ where: { id: evalBId }, select: { status: true, totalScore: true } }) : null;
    assert('Setup: COMPANY evaluation for B SUBMITTED (unpublished)', evalBState?.status === 'SUBMITTED' && evalBState.totalScore === 60);

    // ── Defense ───────────────────────────────────────────────────────────────
    const sessionFA = await setupCompletedDefense({
      managerToken: hodAToken, academicYear, department: deptA,
      panel: [{ userId: asUser.id }, { userId: hodA.id }],
      scores: [{ token: asToken, score: 80 }, { token: hodAToken, score: 90 }],
      placementId: placementAId,
    });
    assert('Setup: Defense session FA (deptA) COMPLETED (80+90 / 2×100)', !!sessionFA);

    // =========================================================================
    // A. AUTHENTICATION
    // =========================================================================
    console.log('\n--- A. AUTHENTICATION ---');

    assert('A1: Unauthenticated list final results → 401', (await GET('/final-results', null)).status === 401);
    assert('A2: Unauthenticated get by placement → 401',
      (await GET(`/placements/${placementAId}/final-result`, null)).status === 401);
    assert('A3: Unauthenticated calculate → 401',
      (await POST(`/placements/${placementAId}/final-result/calculate`, null, {})).status === 401);
    assert('A4: Unauthenticated config → 401', (await GET('/final-results/config', null)).status === 401);

    // =========================================================================
    // B. CONFIG-DRIVEN POLICY — no hard-coded 40/20/40
    // =========================================================================
    console.log('\n--- B. CONFIG-DRIVEN POLICY ---');

    // Seeded config is date-expired (2025-09-01 → 2026-06-30); nothing active yet.
    const cfgNone = await GET('/final-results/config', coordToken);
    assert('B1: No in-effect config → config read 422', cfgNone.status === 422, JSON.stringify(cfgNone.body));
    const calcNoCfg = await POST(`/placements/${placementAId}/final-result/calculate`, coordToken, {});
    assert('B2: Calculation without active config → 422', calcNoCfg.status === 422, JSON.stringify(calcNoCfg.body));

    const cfg = await prisma.gradeConfiguration.create({
      data: {
        name: `Stage15 Config ${ts}`,
        companyWeight: 0.5, academicWeight: 0.3, defenseWeight: 0.2,
        minimumPassScore: 60, isActive: true,
        effectiveFrom: new Date(Date.now() - 30 * 86400000),
        effectiveTo: new Date(Date.now() + 365 * 86400000),
      },
    });
    cleanup.gradeConfigurations.push(cfg.id);

    const cfgRes = await GET('/final-results/config', coordToken);
    assert('B3: Active config read exposes weight set 0.5/0.3/0.2',
      cfgRes.status === 200 && cfgRes.body?.data?.companyWeight === 0.5 &&
      cfgRes.body?.data?.academicWeight === 0.3 && cfgRes.body?.data?.defenseWeight === 0.2,
      JSON.stringify(cfgRes.body));
    assert('B4: Config is NOT the 40/20/40 placeholder',
      cfgRes.body?.data?.companyWeight !== 0.4 && cfgRes.body?.data?.defenseWeight !== 0.4);
    assert('B5: HOD config read 200, student config read 403',
      (await GET('/final-results/config', hodAToken)).status === 200 &&
      (await GET('/final-results/config', studAToken)).status === 403);

    // =========================================================================
    // C. COMPONENT VALIDATION — missing / unpublished rejected
    // =========================================================================
    console.log('\n--- C. COMPONENT VALIDATION ---');

    const calcB = await POST(`/placements/${placementBId}/final-result/calculate`, coordToken, {});
    assert('C1: Unpublished COMPANY eval → calculation blocked (422)',
      calcB.status === 422 && (calcB.body?.message || '').includes('COMPANY evaluation'),
      JSON.stringify(calcB.body));

    const calcCBefore = await POST(`/placements/${placementCId}/final-result/calculate`, coordToken, {});
    assert('C2: Missing DEFENSE → calculation blocked (422)',
      calcCBefore.status === 422 && (calcCBefore.body?.message || '').includes('DEFENSE'),
      JSON.stringify(calcCBefore.body));

    // Complete Placement C's defense so it becomes calculable.
    const sessionFC = await setupCompletedDefense({
      managerToken: hodAToken, academicYear, department: deptA,
      panel: [{ userId: asUser.id }],
      scores: [{ token: asToken, score: 100 }],
      placementId: placementCId,
    });
    assert('Setup: Defense session FC (deptA) COMPLETED (100/100)', !!sessionFC);

    // =========================================================================
    // D. CALCULATION
    // =========================================================================
    console.log('\n--- D. CALCULATION ---');

    const calcA1 = await POST(`/placements/${placementAId}/final-result/calculate`, coordToken, {});
    assert('D1: Coordinator calculates Placement A (201)',
      calcA1.status === 201, JSON.stringify(calcA1.body));

    const d1 = calcA1.body?.data || {};
    assert('D2: Component scores = (85, 77.5, 85)',
      d1.companyScore === 85 && d1.academicScore === 77.5 && d1.defenseScore === 85,
      JSON.stringify(d1));
    assert('D3: finalScore = 0.5×85 + 0.3×77.5 + 0.2×85 = 82.75',
      d1.finalScore === 82.75, JSON.stringify(d1));
    assert('D4: No letter grade invented (grade = null)', d1.grade === null, JSON.stringify(d1));
    assert('D5: Status CALCULATED with calculatedAt set',
      d1.status === 'CALCULATED' && !!d1.calculatedAt, JSON.stringify(d1));

    const calcA2 = await POST(`/placements/${placementAId}/final-result/calculate`, coordToken, {});
    assert('D6: Repeated calculation succeeds (idempotent, 201)', calcA2.status === 201, JSON.stringify(calcA2.body));
    const finalRows = await prisma.finalResult.count({ where: { placementId: placementAId } });
    assert('D7: Exactly one FinalResult row for Placement A', finalRows === 1, `count=${finalRows}`);

    const auditRecalc = await prisma.auditLog.count({ where: { action: 'FINAL_RESULT_RECALCULATED' } });
    const auditCalc = await prisma.auditLog.count({ where: { action: 'FINAL_RESULT_CALCULATED' } });
    assert('D8: FINAL_RESULT_RECALCULATED audited', auditRecalc >= 1, `count=${auditRecalc}`);
    assert('D9: FINAL_RESULT_CALCULATED audited', auditCalc >= 1, `count=${auditCalc}`);

    const byPlacement = await GET(`/placements/${placementAId}/final-result`, coordToken);
    assert('D10: GET by placement returns same result (200)',
      byPlacement.status === 200 && byPlacement.body?.data?.finalScore === 82.75,
      JSON.stringify(byPlacement.body));

    const calcC1 = await POST(`/placements/${placementCId}/final-result/calculate`, hodAToken, {});
    assert('D11: HOD-A calculates Placement C (201, same-dept allowed)',
      calcC1.status === 201, JSON.stringify(calcC1.body));
    assert('D12: Full marks boundary → finalScore 100',
      calcC1.body?.data?.finalScore === 100, JSON.stringify(calcC1.body));
    assert('D13: Placement C grade null, status CALCULATED',
      calcC1.body?.data?.grade === null && calcC1.body?.data?.status === 'CALCULATED');

    const calcRejected = await POST(`/placements/${rejectedPlacement.id}/final-result/calculate`, coordToken, {});
    assert('D14: Non-eligible placement (REQUESTED) calculation → 422',
      calcRejected.status === 422 && (calcRejected.body?.message || '').includes('not eligible'),
      JSON.stringify(calcRejected.body));

    // =========================================================================
    // E. MASS ASSIGNMENT
    // =========================================================================
    console.log('\n--- E. MASS ASSIGNMENT ---');

    const massFields = [
      { finalScore: 99 },
      { grade: 'A' },
      { companyScore: 100 },
      { companyWeight: 0.9 },
      { studentId: '00000000-0000-0000-0000-000000000000' },
      { approvedByAdvisorId: '00000000-0000-0000-0000-000000000000' },
    ];
    for (let i = 0; i < massFields.length; i++) {
      const payload = massFields[i];
      const resMass = await POST(`/placements/${placementAId}/final-result/calculate`, coordToken, payload);
      assert(`E${i + 1}: Client cannot set ${Object.keys(payload)[0]} (422)`,
        resMass.status === 422, JSON.stringify(resMass.body));
    }

    // =========================================================================
    // F. READ SCOPING
    // =========================================================================
    console.log('\n--- F. READ SCOPING ---');

    const studAGet = await GET(`/placements/${placementAId}/final-result`, studAToken);
    assert('F1: Student A reads own result (200, finalScore)', studAGet.status === 200 && studAGet.body?.data?.finalScore === 82.75, JSON.stringify(studAGet.body));
    const studAList = await GET('/final-results', studAToken);
    assert('F2: Student A list contains only own result',
      studAList.status === 200 && studAList.body?.data?.every((r) => r.placementId === placementAId),
      JSON.stringify(studAList.body));
    assert('F3: Student B cannot read Placement A result (404)',
      (await GET(`/placements/${placementAId}/final-result`, studBToken)).status === 404);
    const studBList = await GET('/final-results', studBToken);
    assert('F4: Student B list excludes Placement A',
      studBList.status === 200 && !studBList.body?.data?.some((r) => r.placementId === placementAId));

    const csList = await GET('/final-results', csToken);
    assert('F5: Company supervisor list is empty (200)', csList.status === 200 && csList.body?.data?.length === 0, JSON.stringify(csList.body));
    assert('F6: Company supervisor GET placement A result → 404',
      (await GET(`/placements/${placementAId}/final-result`, csToken)).status === 404);
    const resultAId = calcA1.body?.data?.id;
    assert('F7: Company supervisor GET final result by id → 404',
      (await GET(`/final-results/${resultAId}`, csToken)).status === 404);

    assert('F8: Academic supervisor (assigned) reads A result (200)',
      (await GET(`/final-results/${resultAId}`, asToken)).status === 200);
    const asList = await GET('/final-results', asToken);
    assert('F9: Academic supervisor list contains exactly A and C',
      asList.status === 200 && asList.body?.data?.length === 2 &&
      asList.body?.data?.some((r) => r.placementId === placementAId) &&
      asList.body?.data?.some((r) => r.placementId === placementCId),
      JSON.stringify(asList.body));
    assert('F10: Unassigned academic supervisor (as2) → 404',
      (await GET(`/final-results/${resultAId}`, as2Token)).status === 404);
    const as2List = await GET('/final-results', as2Token);
    assert('F11: as2 list excludes assigned results', as2List.status === 200 && as2List.body?.data?.length === 0);

    assert('F12: HOD-A reads A result (200, same dept)',
      (await GET(`/final-results/${resultAId}`, hodAToken)).status === 200);
    const hodAList = await GET('/final-results', hodAToken);
    assert('F13: HOD-A list restricted to deptA results',
      hodAList.status === 200 && hodAList.body?.data?.every((r) => r.placement?.departmentId === deptA.id),
      JSON.stringify(hodAList.body));
    assert('F14: HOD-B cannot read deptA result (404)',
      (await GET(`/final-results/${resultAId}`, hodBToken)).status === 404);
    const hodBList = await GET('/final-results', hodBToken);
    assert('F15: HOD-B list has no deptA results (404-free, empty or deptB only)',
      hodBList.status === 200 && !hodBList.body?.data?.some((r) => r.placement?.departmentId === deptA.id));

    // =========================================================================
    // G. WRITE SCOPE
    // =========================================================================
    console.log('\n--- G. WRITE SCOPE ---');

    assert('G1: HOD-A cannot calculate deptB placement (403)',
      (await POST(`/placements/${placementBId}/final-result/calculate`, hodAToken, {})).status === 403);
    assert('G2: HOD-B cannot calculate deptA placement (403)',
      (await POST(`/placements/${placementAId}/final-result/calculate`, hodBToken, {})).status === 403);
    assert('G3: Student A cannot calculate own placement (403)',
      (await POST(`/placements/${placementAId}/final-result/calculate`, studAToken, {})).status === 403);
    assert('G4: Student cannot calculate another student\'s placement (403)',
      (await POST(`/placements/${placementBId}/final-result/calculate`, studAToken, {})).status === 403);
    assert('G5: Academic supervisor cannot calculate (403)',
      (await POST(`/placements/${placementAId}/final-result/calculate`, asToken, {})).status === 403);
    assert('G6: Company supervisor cannot calculate (403)',
      (await POST(`/placements/${placementAId}/final-result/calculate`, csToken, {})).status === 403);
    assert('G7: Nonexistent placement calculate → 404',
      (await POST('/placements/00000000-0000-0000-0000-000000000000/final-result/calculate', coordToken, {})).status === 404);
    assert('G8: No approval endpoint exists (POST approve → 404)',
      (await POST(`/final-results/${resultAId}/approve`, coordToken, {})).status === 404);
    assert('G9: No rejection endpoint exists (POST reject → 404)',
      (await POST(`/final-results/${resultAId}/reject`, coordToken, {})).status === 404);

    // =========================================================================
    // H. APPROVED-OVERWRITE GUARD
    // =========================================================================
    console.log('\n--- H. APPROVED-OVERWRITE GUARD ---');

    const approvedForB = await prisma.finalResult.upsert({
      where: { placementId: placementBId },
      create: {
        placementId: placementBId, companyScore: 50, academicScore: 50, defenseScore: 50,
        finalScore: 50, grade: null, status: 'APPROVED', calculatedAt: new Date(),
      },
      update: {},
    });
    const calcApproved = await POST(`/placements/${placementBId}/final-result/calculate`, coordToken, {});
    assert('H1: Approved result cannot be silently overwritten (422)',
      calcApproved.status === 422 && (calcApproved.body?.message || '').includes('APPROVED'),
      JSON.stringify(calcApproved.body));
    const afterBlock = await prisma.finalResult.findUnique({ where: { id: approvedForB.id } });
    assert('H2: Approved result unchanged (finalScore 50, status APPROVED)',
      afterBlock?.status === 'APPROVED' && afterBlock?.finalScore === 50);
    const auditBlocked = await prisma.auditLog.count({
      where: { action: 'FINAL_RESULT_RECALCULATED', entityId: approvedForB.id },
    });
    assert('H3: No recalculation audit emitted for the blocked result', auditBlocked === 0, `count=${auditBlocked}`);

    // =========================================================================
    // I. WEIGHT-INTEGRITY VALIDATION
    // =========================================================================
    console.log('\n--- I. WEIGHT-INTEGRITY VALIDATION ---');

    const badSum = await prisma.gradeConfiguration.create({
      data: {
        name: `Bad Sum ${ts}`, companyWeight: 0.6, academicWeight: 0.6, defenseWeight: 0.0,
        minimumPassScore: 60, isActive: true,
        effectiveFrom: new Date(Date.now() - 30 * 86400000),
        effectiveTo: new Date(Date.now() + 365 * 86400000),
      },
    });
    cleanup.gradeConfigurations.push(badSum.id);
    const calcBadSum = await POST(`/placements/${placementAId}/final-result/calculate`, coordToken, {});
    assert('I1: Config weights that do not sum to 1.0 → 422',
      calcBadSum.status === 422 && (calcBadSum.body?.message || '').includes('sum'),
      JSON.stringify(calcBadSum.body));

    const badRange = await prisma.gradeConfiguration.create({
      data: {
        name: `Bad Range ${ts}`, companyWeight: 1.5, academicWeight: 0.0, defenseWeight: 0.0,
        minimumPassScore: 60, isActive: true,
        effectiveFrom: new Date(Date.now() - 30 * 86400000),
        effectiveTo: new Date(Date.now() + 365 * 86400000),
      },
    });
    cleanup.gradeConfigurations.push(badRange.id);
    const calcBadRange = await POST(`/placements/${placementAId}/final-result/calculate`, coordToken, {});
    assert('I2: Config weight outside [0,1] → 422',
      calcBadRange.status === 422 && (calcBadRange.body?.message || '').includes('between 0 and 1'),
      JSON.stringify(calcBadRange.body));

    // =========================================================================
    // J. REGRESSION
    // =========================================================================
    console.log('\n--- J. REGRESSION ---');

    assert('J1: Placements route works (200)', (await GET('/placements', coordToken)).status === 200);
    assert('J2: Evaluations route works (200)', (await GET('/evaluations', coordToken)).status === 200);
    assert('J3: Defense sessions route works (200)', (await GET('/defense-sessions', coordToken)).status === 200);
    assert('J4: Supervisor assignments route works (200)', (await GET('/supervisor-assignments', coordToken)).status === 200);
    assert('J5: Health endpoint works (200)', (await GET('/health', null)).status === 200);
    assert('J6: A FinalResult exists per calculated placement',
      (await prisma.finalResult.count({ where: { placementId: { in: [placementAId, placementCId] } } })) === 2);

  } catch (err) {
    console.error('FATAL ERROR:', err);
    failed++;
  } finally {
    const { PrismaClient } = await import('@prisma/client');
    const prisma2 = new PrismaClient();
    await doCleanup(prisma2);
    await prisma2.$disconnect();
  }

  console.log(`\n=== STAGE 15 RESULTS: ${passed} passed, ${failed} failed ===`);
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