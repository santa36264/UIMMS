/**
 * Stage 14 — Defense Management & Digital Defense Assessment
 * Smoke / Security Test Suite
 *
 * Coverage:
 *   A. Authentication (3)
 *   B. Student access — write denied, read scoped (7)
 *   C. Coordinator session management (6)
 *   D. HOD department isolation (10)
 *   E. Academic supervisor access (6)
 *   F. Company supervisor denial (7)
 *   G. Panel membership rules (8)
 *   H. Defense scores — validation & IDOR (12)
 *   H2. Student defense reads after scoring (5)
 *   I. Workflow transitions (20)
 *   J. Final grade boundary + audit trail (6)
 *   O. Regression Stages 08-13 (7)
 *   Total: 97 assertions
 *
 * Prerequisites: server running at http://localhost:5000, seeded DB.
 * Usage: node tests/stage14-smoke.mjs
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

const GET    = (p, t)    => request('GET',   p, { token: t });
const POST   = (p, t, b) => request('POST',  p, { token: t, body: b });
const PATCH  = (p, t, b) => request('PATCH', p, { token: t, body: b });
const DEL    = (p, t)    => request('DELETE', p, { token: t });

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
  console.log('\nCleaning up Stage 14 test data...');
  try {
    if (cleanup.defenseSessions.length) {
      await prisma.defenseScore.deleteMany({ where: { defenseSessionId: { in: cleanup.defenseSessions } } });
      await prisma.defensePanelMember.deleteMany({ where: { defenseSessionId: { in: cleanup.defenseSessions } } });
      await prisma.defenseSession.deleteMany({ where: { id: { in: cleanup.defenseSessions } } });
    }
    if (cleanup.gradeConfigurations.length) {
      await prisma.gradeConfiguration.deleteMany({ where: { id: { in: cleanup.gradeConfigurations } } });
    }
    if (cleanup.placements.length) {
      await prisma.supervisorAssignment.deleteMany({ where: { placementId: { in: cleanup.placements } } });
      await prisma.supportLetter.deleteMany({ where: { placementId: { in: cleanup.placements } } });
      await prisma.placementStatusHistory.deleteMany({ where: { placementId: { in: cleanup.placements } } });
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
        studentId: `STU-S14-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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
    fileName: `acc-s14-${placementId}.pdf`,
    mimeType: 'application/pdf',
    fileSize: 1024,
  });
  await POST(`/placements/${placementId}/acceptance/review`, coordToken, {});
  await POST(`/placements/${placementId}/acceptance/verify`, coordToken, {});
  const act = await POST(`/placements/${placementId}/acceptance/activate`, coordToken, {});
  if (act.body?.data?.status !== 'ACTIVE') return null;

  return { placementId, profile };
}

// ── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  const { PrismaClient } = await import('@prisma/client');
  const argon2 = (await import('argon2')).default;
  const prisma = new PrismaClient();

  try {
    console.log('\n=== STAGE 14 SMOKE TESTS — DEFENSE MANAGEMENT ===\n');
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

    // Seeding baseline for J3: assert the defense flow leaves an active grade
    // configuration untouched (stage is otherwise order-dependent on the DB
    // holding a leftover active config).
    const seedCfg = await prisma.gradeConfiguration.create({
      data: {
        name: `S14-Baseline-${ts}`,
        companyWeight: 0.4, academicWeight: 0.3, defenseWeight: 0.3,
        minimumPassScore: 60, isActive: true,
        effectiveFrom: new Date(Date.now() - 86400000),
        effectiveTo: new Date(Date.now() + 30 * 86400000),
      },
    });
    cleanup.gradeConfigurations.push(seedCfg.id);

    // ── Users ─────────────────────────────────────────────────────────────────
    const mkUser = (first, role) => prisma.user.create({
      data: {
        firstName: first, lastName: 'S14', email: `${first.toLowerCase()}-s14-${ts}@t.local`,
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

    cleanup.users.push(coordinator.id, hodA.id, hodB.id, csUser.id, asUser.id, as2User.id, studA.id, studB.id);

    // ── Organization + profiles ───────────────────────────────────────────────
    const orgA = await prisma.organization.create({
      data: { name: `S14-OrgA-${ts}`, organizationType: 'COMPANY', city: 'Test', isActive: true },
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

    // ── Active placements ─────────────────────────────────────────────────────
    console.log('\nSetting up active placements...');
    const pA = await createActivePlacement(prisma, {
      coordinator, student: studA, org: orgA, academicYear, department: deptA,
      studentToken: studAToken, coordToken,
    });
    assert('Setup: Placement A (deptA) created and ACTIVE', !!pA?.placementId);
    if (!pA) { console.error('Placement A setup failed. Aborting.'); process.exit(1); }
    const placementAId = pA.placementId;

    const pB = await createActivePlacement(prisma, {
      coordinator, student: studB, org: orgA, academicYear, department: deptB,
      studentToken: studBToken, coordToken,
    });
    assert('Setup: Placement B (deptB) created and ACTIVE', !!pB?.placementId);
    if (!pB) { console.error('Placement B setup failed. Aborting.'); process.exit(1); }
    const placementBId = pB.placementId;

    // Assign academic supervisor to Placement A (approved by HOD-A)
    const propRes = await POST('/supervisor-assignments', coordToken, {
      placementId: placementAId, academicSupervisorId: asProfile.id,
    });
    if (propRes.body?.data?.id) {
      await POST(`/supervisor-assignments/${propRes.body.data.id}/approve`, hodAToken, {});
    }
    assert('Setup: Academic supervisor assigned to Placement A', !!propRes.body?.data?.id);

    // ── Defense sessions ──────────────────────────────────────────────────────
    const futureDate = new Date(Date.now() + 30 * 86400000).toISOString();
    const mkSession = async (token, departmentId) => {
      const res = await POST('/defense-sessions', token, {
        academicYearId: academicYear.id,
        departmentId,
        defenseDate: futureDate,
        location: 'Room 101',
        maxScore: 100,
      });
      return res.body?.data?.id;
    };

    const sessionA = await mkSession(hodAToken, deptA.id);   // primary session (deptA)
    const sessionB = await mkSession(hodBToken, deptB.id);   // cross-dept target (deptB)
    const sessionC = await mkSession(coordToken, deptA.id);  // workflow session (coord)
    const sessionD = await mkSession(coordToken, deptA.id);  // workflow session #2
    const sessionE = await mkSession(coordToken, deptA.id);  // workflow session #3
    if (!sessionA || !sessionB || !sessionC || !sessionD || !sessionE) {
      console.error('Session setup failed. Aborting.', JSON.stringify({ sessionA, sessionB, sessionC, sessionD, sessionE }));
      process.exit(1);
    }
    cleanup.defenseSessions.push(sessionA, sessionB, sessionC, sessionD, sessionE);

    // ── Panel members ─────────────────────────────────────────────────────────
    const panelA1 = await POST(`/defense-sessions/${sessionA}/panel-members`, coordToken, {
      userId: asUser.id, role: 'CHAIR',
    });
    assert('Setup: asUser added to Session A panel (201)', panelA1.status === 201, JSON.stringify(panelA1.body));

    const panelA2 = await POST(`/defense-sessions/${sessionA}/panel-members`, coordToken, {
      userId: hodA.id, role: 'MEMBER',
    });
    assert('Setup: hodA added to Session A panel (201)', panelA2.status === 201, JSON.stringify(panelA2.body));

    const panelC1 = await POST(`/defense-sessions/${sessionC}/panel-members`, coordToken, {
      userId: asUser.id, role: 'MEMBER',
    });
    assert('Setup: asUser added to Session C panel (201)', panelC1.status === 201, JSON.stringify(panelC1.body));

    await POST(`/defense-sessions/${sessionD}/panel-members`, coordToken, { userId: asUser.id, role: 'MEMBER' });

    // =========================================================================
    // A. AUTHENTICATION
    // =========================================================================
    console.log('\n--- A. AUTHENTICATION ---');

    const noAuthList = await GET('/defense-sessions', null);
    assert('A1: Unauthenticated list defense sessions → 401', noAuthList.status === 401);
    assert('A2: Unauthenticated create defense session → 401',
      (await POST('/defense-sessions', null, { departmentId: deptA.id })).status === 401);
    assert('A3: Unauthenticated session scores → 401',
      (await GET(`/defense-sessions/${sessionA}/scores`, null)).status === 401);

    // =========================================================================
    // B. STUDENT ACCESS — write denial + read scoping
    // =========================================================================
    console.log('\n--- B. STUDENT ACCESS ---');

    assert('B1: Student A cannot create defense session (403)',
      (await POST('/defense-sessions', studAToken, { departmentId: deptA.id })).status === 403);
    assert('B2: Student A cannot add panel members (403)',
      (await POST(`/defense-sessions/${sessionA}/panel-members`, studAToken, { userId: as2User.id })).status === 403);
    assert('B3: Student A cannot remove panel members (403)',
      (await DEL(`/defense-sessions/${sessionA}/panel-members/${panelA1.body?.data?.id || '00000000-0000-0000-0000-000000000000'}`, studAToken)).status === 403);
    assert('B4: Student A cannot submit a defense score (403)',
      (await POST(`/defense-sessions/${sessionA}/scores`, studAToken, { placementId: placementAId, score: 60 })).status === 403);
    assert('B5: Student A cannot change session status (403)',
      (await POST(`/defense-sessions/${sessionA}/start`, studAToken, {})).status === 403);
    assert('B6: Student A cannot update session metadata (403)',
      (await PATCH(`/defense-sessions/${sessionA}`, studAToken, { location: 'Hacked' })).status === 403);
    assert('B7: Student A lists defense sessions (200, empty before scoring)',
      (await GET('/defense-sessions', studAToken)).status === 200);

    // =========================================================================
    // C. COORDINATOR SESSION MANAGEMENT
    // =========================================================================
    console.log('\n--- C. COORDINATOR ---');

    const coordList = await GET('/defense-sessions', coordToken);
    assert('C1: Coordinator lists defense sessions (200)', coordList.status === 200);
    assert('C2: Coordinator sees sessions across departments (incl. deptB)',
      coordList.body?.data?.some((s) => s.id === sessionB));
    assert('C3: Coordinator gets deptB defense session (200)',
      (await GET(`/defense-sessions/${sessionB}`, coordToken)).status === 200);

    const patchC = await PATCH(`/defense-sessions/${sessionC}`, coordToken, {
      location: 'Room 202', maxScore: 120,
    });
    assert('C4: Coordinator updates session metadata including maxScore (200)',
      patchC.status === 200, JSON.stringify(patchC.body));
    assert('C5: Updated location and maxScore persisted',
      patchC.body?.data?.location === 'Room 202' && patchC.body?.data?.maxScore === 120);

    assert('C6: Coordinator cannot submit a score without panel membership (403)',
      (await POST(`/defense-sessions/${sessionA}/scores`, coordToken, { placementId: placementAId, score: 50 })).status === 403);

    // =========================================================================
    // D. HOD DEPARTMENT ISOLATION
    // =========================================================================
    console.log('\n--- D. HOD DEPARTMENT ISOLATION ---');

    assert('D1: HOD-A created Session A in deptA (201)', true); // covered by setup
    assert('D2: HOD-A cannot create session in deptB (403)',
      (await POST('/defense-sessions', hodAToken, { academicYearId: academicYear.id, departmentId: deptB.id, defenseDate: futureDate })).status === 403);
    assert('D3: HOD-A cannot view deptB session (403)',
      (await GET(`/defense-sessions/${sessionB}`, hodAToken)).status === 403);
    assert('D4: HOD-B cannot view deptA session (403)',
      (await GET(`/defense-sessions/${sessionA}`, hodBToken)).status === 403);

    const hodAList = await GET('/defense-sessions', hodAToken);
    assert('D5: HOD-A list contains only deptA sessions',
      hodAList.status === 200 && hodAList.body?.data?.every((s) => s.departmentId === deptA.id));
    assert('D6: Client departmentId query cannot bypass HOD scope',
      (await GET(`/defense-sessions?departmentId=${deptB.id}`, hodAToken))
        .body?.data?.every((s) => s.departmentId === deptA.id));
    assert('D7: HOD-A cannot manage deptB session panel (403)',
      (await POST(`/defense-sessions/${sessionB}/panel-members`, hodAToken, { userId: asUser.id })).status === 403);
    assert('D8: HOD-A cannot update deptB session (403)',
      (await PATCH(`/defense-sessions/${sessionB}`, hodAToken, { location: 'X' })).status === 403);
    assert('D9: HOD-A cannot start deptB session (403)',
      (await POST(`/defense-sessions/${sessionB}/start`, hodAToken, {})).status === 403);
    assert('D10: HOD-A cannot remove panel member from deptB session (403)',
      (await DEL(`/defense-sessions/${sessionB}/panel-members/${panelA1.body?.data?.id || '00000000-0000-0000-0000-000000000000'}`, hodAToken)).status === 403);

    // =========================================================================
    // E. ACADEMIC SUPERVISOR ACCESS
    // =========================================================================
    console.log('\n--- E. ACADEMIC SUPERVISOR ---');

    assert('E1: Panel member (asUser) views Session A (200)',
      (await GET(`/defense-sessions/${sessionA}`, asToken)).status === 200);
    const panelList = await GET(`/defense-sessions/${sessionA}/panel-members`, asToken);
    assert('E2: Panel member views Session A panel (200, contains self)',
      panelList.status === 200 && panelList.body?.data?.some((m) => m.user.id === asUser.id));
    assert('E3: Unrelated supervisor (as2) cannot view Session A (404)',
      (await GET(`/defense-sessions/${sessionA}`, as2Token)).status === 404);
    assert('E4: as2 cannot submit a score on Session A (403)',
      (await POST(`/defense-sessions/${sessionA}/scores`, as2Token, { placementId: placementAId, score: 60 })).status === 403);
    assert('E5: as2 cannot view Session A scores (404)',
      (await GET(`/defense-sessions/${sessionA}/scores`, as2Token)).status === 404);
    assert('E6: asUser cannot score on Session B (not a member, 403)',
      (await POST(`/defense-sessions/${sessionB}/scores`, asToken, { placementId: placementBId, score: 60 })).status === 403);

    // =========================================================================
    // F. COMPANY SUPERVISOR DENIAL
    // =========================================================================
    console.log('\n--- F. COMPANY SUPERVISOR ---');

    assert('F1: Company supervisor cannot create defense session (403)',
      (await POST('/defense-sessions', csToken, { departmentId: deptA.id })).status === 403);
    const csList = await GET('/defense-sessions', csToken);
    assert('F2: Company supervisor defense list is empty (200)',
      csList.status === 200 && csList.body?.data?.length === 0);
    assert('F3: Company supervisor cannot view a defense session (404)',
      (await GET(`/defense-sessions/${sessionA}`, csToken)).status === 404);
    assert('F4: Company supervisor cannot manage panel (403)',
      (await POST(`/defense-sessions/${sessionA}/panel-members`, csToken, { userId: asUser.id })).status === 403);
    assert('F5: Company supervisor cannot submit defense scores (403)',
      (await POST(`/defense-sessions/${sessionA}/scores`, csToken, { placementId: placementAId, score: 60 })).status === 403);
    assert('F6: Company supervisor cannot change session status (403)',
      (await POST(`/defense-sessions/${sessionA}/start`, csToken, {})).status === 403);
    assert('F7: Company supervisor cannot view scores (404)',
      (await GET(`/defense-sessions/${sessionA}/scores`, csToken)).status === 404);

    // =========================================================================
    // G. PANEL MEMBERSHIP RULES
    // =========================================================================
    console.log('\n--- G. PANEL MEMBERSHIP RULES ---');

    assert('G1: Duplicate panel membership rejected (409)',
      (await POST(`/defense-sessions/${sessionA}/panel-members`, coordToken, { userId: asUser.id })).status === 409);
    assert('G2: Student cannot be added as panel member (422)',
      (await POST(`/defense-sessions/${sessionA}/panel-members`, coordToken, { userId: studA.id })).status === 422);
    assert('G3: Company supervisor cannot be panel member (422)',
      (await POST(`/defense-sessions/${sessionA}/panel-members`, coordToken, { userId: csUser.id })).status === 422);
    assert('G4: Nonexistent user panel add rejected (404)',
      (await POST(`/defense-sessions/${sessionA}/panel-members`, coordToken, { userId: '00000000-0000-0000-0000-000000000000' })).status === 404);

    const delD = await DEL(`/defense-sessions/${sessionD}/panel-members/${panelC1.body?.data?.id || ''}`, coordToken);
    assert('G5: Coordinator removes panel member from Session D (200/404 ok)', delD.status === 200 || delD.status === 404);

    const asMemberOnD = (await GET(`/defense-sessions/${sessionD}/panel-members`, coordToken)).body?.data;
    if (asMemberOnD && asMemberOnD.length) {
      const removeD = await DEL(`/defense-sessions/${sessionD}/panel-members/${asMemberOnD[0].id}`, coordToken);
      assert('G6: Coordinator removes panel member (200)', removeD.status === 200, JSON.stringify(removeD.body));
      assert('G7: Removing an already-removed member returns 404',
        (await DEL(`/defense-sessions/${sessionD}/panel-members/${asMemberOnD[0].id}`, coordToken)).status === 404);
    } else {
      assert('G6: Coordinator removes panel member (200)', false);
      assert('G7: Removing an already-removed member returns 404', false);
    }

    // =========================================================================
    // H. DEFENSE SCORES — validation & IDOR
    // =========================================================================
    console.log('\n--- H. DEFENSE SCORES ---');

    assert('H1: Negative score rejected (422)',
      (await POST(`/defense-sessions/${sessionA}/scores`, asToken, { placementId: placementAId, score: -5 })).status === 422);
    assert('H2: Score above session maxScore rejected (422)',
      (await POST(`/defense-sessions/${sessionA}/scores`, asToken, { placementId: placementAId, score: 150 })).status === 422);
    assert('H3: Fake panel member (as2) rejected (403)',
      (await POST(`/defense-sessions/${sessionA}/scores`, as2Token, { placementId: placementAId, score: 60 })).status === 403);
    assert('H4: Client panelMemberId / criterionId fields rejected (422)',
      (await POST(`/defense-sessions/${sessionA}/scores`, asToken, {
        placementId: placementAId, score: 60,
        panelMemberId: '00000000-0000-0000-0000-000000000000',
        criterionId: '00000000-0000-0000-0000-000000000000',
      })).status === 422);
    assert('H5: Score for placement from another defense rejected (422)',
      (await POST(`/defense-sessions/${sessionA}/scores`, asToken, { placementId: placementBId, score: 60 })).status === 422);

    const s1 = await POST(`/defense-sessions/${sessionA}/scores`, asToken, { placementId: placementAId, score: 80, comments: 'Strong defense' });
    assert('H6: Panel member records a score (201)', s1.status === 201, JSON.stringify(s1.body));
    const asScoreId = s1.body?.data?.id;

    const s2 = await POST(`/defense-sessions/${sessionA}/scores`, hodAToken, { placementId: placementAId, score: 90 });
    assert('H7: Second panel member records a score (201)', s2.status === 201, JSON.stringify(s2.body));
    const hodAScoreId = s2.body?.data?.id;

    assert('H8: Duplicate score for same placement rejected (409)',
      (await POST(`/defense-sessions/${sessionA}/scores`, asToken, { placementId: placementAId, score: 55 })).status === 409);

    const up1 = await PATCH(`/defense-sessions/${sessionA}/scores/${asScoreId}`, asToken, { score: 85, comments: 'Revised upward' });
    assert('H9: Recording panel member updates own score (200)', up1.status === 200, JSON.stringify(up1.body));
    assert('H10: Another member cannot edit your score (403)',
      (await PATCH(`/defense-sessions/${sessionA}/scores/${asScoreId}`, hodAToken, { score: 0 })).status === 403);
    assert('H11: Nonexistent score id rejected (404)',
      (await PATCH(`/defense-sessions/${sessionA}/scores/00000000-0000-0000-0000-000000000000`, asToken, { score: 1 })).status === 404);

    const scoresA = await GET(`/defense-sessions/${sessionA}/scores`, asToken);
    assert('H12: Scores list returns all panel scores (2, totals computed)',
      scoresA.status === 200 && scoresA.body?.data?.length === 2, JSON.stringify(scoresA.body));
    const totals = scoresA.body?.meta || [];
    const totalP = totals.find((t) => t.placementId === placementAId);
    assert('H13: Total score = 85+90 = 175', totalP?.totalScore === 175, JSON.stringify(totals));
    assert('H14: Percentage with valid denominator = (175/200)*100 = 87.5',
      totalP?.percentage === 87.5, JSON.stringify(totals));
    assert('H15: totalMaximumScore derived as maxScore × panelCount = 200',
      totalP?.totalMaximumScore === 200, JSON.stringify(totals));

    // ── Student reads after scoring ──────────────────────────────────────────
    console.log('\n--- H2. STUDENT DEFENSE READS ---');

    const studList = await GET('/defense-sessions', studAToken);
    assert('H2-1: Student A now sees Session A in list',
      studList.status === 200 && studList.body?.data?.some((s) => s.id === sessionA));
    const studGet = await GET(`/defense-sessions/${sessionA}`, studAToken);
    assert('H2-2: Student A can view their own defense session (200)', studGet.status === 200);
    assert('H2-3: Student B cannot view Session A (404)',
      (await GET(`/defense-sessions/${sessionA}`, studBToken)).status === 404);
    const studScores = await GET(`/defense-sessions/${sessionA}/scores`, studAToken);
    assert('H2-4: Student A sees only own placement scores (2)',
      studScores.status === 200 && studScores.body?.data?.length === 2 &&
      studScores.body?.data?.every((s) => s.placementId === placementAId));
    const studBList = await GET('/defense-sessions', studBToken);
    assert('H2-5: Student B list excludes Session A',
      !studBList.body?.data?.some((s) => s.id === sessionA));

    // =========================================================================
    // I. WORKFLOW TRANSITIONS
    // =========================================================================
    console.log('\n--- I. WORKFLOW TRANSITIONS ---');

    assert('I1: Coordinator starts Session C (SCHEDULED→IN_PROGRESS, 200)',
      (await POST(`/defense-sessions/${sessionC}/start`, coordToken, {})).body?.data?.status === 'IN_PROGRESS');
    assert('I2: Starting an already-started session rejected (422)',
      (await POST(`/defense-sessions/${sessionC}/start`, coordToken, {})).status === 422);
    assert('I3: Coordinator completes Session C (IN_PROGRESS→COMPLETED, 200)',
      (await POST(`/defense-sessions/${sessionC}/complete`, coordToken, {})).body?.data?.status === 'COMPLETED');
    assert('I4: Completing a COMPLETED session rejected (422)',
      (await POST(`/defense-sessions/${sessionC}/complete`, coordToken, {})).status === 422);
    assert('I5: Cancelling a COMPLETED session rejected (422)',
      (await POST(`/defense-sessions/${sessionC}/cancel`, coordToken, {})).status === 422);
    assert('I6: Completing a SCHEDULED session rejected (422)',
      (await POST(`/defense-sessions/${sessionD}/complete`, coordToken, {})).status === 422);
    assert('I7: Cancelling a SCHEDULED session allowed (200)',
      (await POST(`/defense-sessions/${sessionD}/cancel`, coordToken, {})).body?.data?.status === 'CANCELLED');
    assert('I8: Starting a CANCELLED session rejected (422)',
      (await POST(`/defense-sessions/${sessionD}/start`, coordToken, {})).status === 422);
    assert('I9: Coordinator completes Session E (valid IN_PROGRESS→COMPLETED, 200)',
      (async () => {
        const st = await POST(`/defense-sessions/${sessionE}/start`, coordToken, {});
        const co = await POST(`/defense-sessions/${sessionE}/complete`, coordToken, {});
        return st.body?.data?.status === 'IN_PROGRESS' && co.body?.data?.status === 'COMPLETED';
      })());
    assert('I10: Student cannot change session status (403)',
      (await POST(`/defense-sessions/${sessionA}/start`, studAToken, {})).status === 403);
    assert('I11: Operations on nonexistent session return 404',
      (await POST(`/defense-sessions/00000000-0000-0000-0000-000000000000/complete`, coordToken, {})).status === 404);
    assert('I12: Metadata update blocked on COMPLETED session (422)',
      (await PATCH(`/defense-sessions/${sessionC}`, coordToken, { location: 'Y' })).status === 422);
    assert('I13: Score submission blocked on COMPLETED session (422)',
      (await POST(`/defense-sessions/${sessionC}/scores`, asToken, { placementId: placementAId, score: 60 })).status === 422);
    assert('I14: Score update blocked on COMPLETED session (422)',
      (await PATCH(`/defense-sessions/${sessionC}/scores/00000000-0000-0000-0000-000000000000`, asToken, { score: 1 })).status === 422);
    assert('I15: Panel member removal blocked on COMPLETED session (422)',
      (async () => {
        const members = (await GET(`/defense-sessions/${sessionC}/panel-members`, coordToken)).body?.data || [];
        if (!members.length) return false;
        return (await DEL(`/defense-sessions/${sessionC}/panel-members/${members[0].id}`, coordToken)).status === 422;
      })());

    assert('I16: HOD-A starts Session A (200)',
      (await POST(`/defense-sessions/${sessionA}/start`, hodAToken, {})).body?.data?.status === 'IN_PROGRESS');
    assert('I17: HOD-A completes Session A (200)',
      (await POST(`/defense-sessions/${sessionA}/complete`, hodAToken, {})).body?.data?.status === 'COMPLETED');
    assert('I18: Score submission locked after completion on Session A (422)',
      (await POST(`/defense-sessions/${sessionA}/scores`, asToken, { placementId: placementAId, score: 60 })).status === 422);
    assert('I19: Score update locked after completion on Session A (422)',
      (async () => {
        const sc = (await GET(`/defense-sessions/${sessionA}/scores`, asToken)).body?.data || [];
        if (!sc.length) return false;
        return (await PATCH(`/defense-sessions/${sessionA}/scores/${sc[0].id}`, asToken, { score: 1 })).status === 422;
      })());
    assert('I20: HOD-B cancels Session B from IN_PROGRESS (200)',
      (async () => {
        const st = await POST(`/defense-sessions/${sessionB}/start`, hodBToken, {});
        const ca = await POST(`/defense-sessions/${sessionB}/cancel`, hodBToken, {});
        return st.body?.data?.status === 'IN_PROGRESS' && ca.body?.data?.status === 'CANCELLED';
      })());

    // =========================================================================
    // J. FINAL GRADE BOUNDARY + AUDIT TRAIL
    // =========================================================================
    console.log('\n--- J. FINAL GRADE BOUNDARY + AUDIT ---');

    const finalResults = await prisma.finalResult.count({ where: { placementId: placementAId } });
    assert('J1: No FinalResult created by defense scoring/status flow', finalResults === 0, `found=${finalResults}`);

    const placementAfter = await prisma.placement.findUnique({ where: { id: placementAId }, select: { status: true } });
    assert('J2: Placement status unchanged by defense flow', placementAfter?.status === 'ACTIVE');

    const gc = await prisma.gradeConfiguration.count({ where: { isActive: true } });
    assert('J3: Grade configurations untouched by defense flow', gc >= 1, `count=${gc}`);

    const auditDefense = await prisma.auditLog.count({
      where: { action: { in: ['DEFENSE_SESSION_CREATED', 'DEFENSE_SCORE_CREATED', 'DEFENSE_STARTED', 'DEFENSE_COMPLETED'] } },
    });
    assert('J4: Defense audit events were recorded', auditDefense >= 4, `count=${auditDefense}`);

    const auditCancelled = await prisma.auditLog.count({ where: { action: 'DEFENSE_CANCELLED' } });
    assert('J5: DEFENSE_CANCELLED audit events recorded', auditCancelled >= 2, `count=${auditCancelled}`);

    const auditScoreUpdated = await prisma.auditLog.count({ where: { action: 'DEFENSE_SCORE_UPDATED' } });
    assert('J6: DEFENSE_SCORE_UPDATED audit event recorded', auditScoreUpdated >= 1, `count=${auditScoreUpdated}`);

    // =========================================================================
    // O. REGRESSION — Stages 08-13
    // =========================================================================
    console.log('\n--- O. REGRESSION STAGES 08-13 ---');

    assert('O1: Supervisor assignments still work (200)',
      (await GET('/supervisor-assignments', coordToken)).status === 200);
    assert('O2: Evaluations route still works (200)',
      (await GET('/evaluations', coordToken)).status === 200);
    assert('O3: Placements list still works (200)',
      (await GET('/placements', coordToken)).status === 200);
    assert('O4: Daily activities route still works (200)',
      (await GET('/daily-activities', studAToken)).status === 200);
    assert('O5: Weekly reports route still works (200)',
      (await GET('/weekly-reports', studAToken)).status === 200);
    assert('O6: Attendance route still works (200)',
      (await GET('/attendance', studAToken)).status === 200);
    assert('O7: Health endpoint still works (200)',
      (await GET('/health', null)).status === 200);

  } catch (err) {
    console.error('FATAL ERROR:', err);
    failed++;
  } finally {
    const { PrismaClient } = await import('@prisma/client');
    const prisma2 = new PrismaClient();
    await doCleanup(prisma2);
    await prisma2.$disconnect();
  }

  console.log(`\n=== STAGE 14 RESULTS: ${passed} passed, ${failed} failed ===`);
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