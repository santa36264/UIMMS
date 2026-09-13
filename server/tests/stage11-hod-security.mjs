/**
 * Stage 11 FIX — HOD Department Isolation Security Tests
 *
 * Verifies the full cross-department IDOR protection for HOD actions on
 * supervisor assignments. Covers all 14 scenarios specified in the Stage 11
 * FIX document, plus HOD profile API tests and list-scope isolation.
 *
 * Prerequisites: server running at http://localhost:5000, seeded DB.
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
const PATCH= (p, t, b) => request('PATCH', p, { token: t, body: b });

let passed = 0;
let failed = 0;
const failures = [];

// Track everything created so cleanup is reliable
const cleanupIds = { users: [], placements: [], organizations: [], hodProfiles: [] };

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

// ── Placement lifecycle helpers (mirrors stage11-smoke.mjs) ──────────────────

async function createPlacementAtLetterStage(
  prisma, { coordinator, student, org, academicYear, department, studentToken, coordToken }
) {
  let profile = await prisma.studentProfile.findFirst({ where: { userId: student.id } });
  if (!profile) {
    profile = await prisma.studentProfile.create({
      data: {
        userId: student.id,
        studentId: `STU-S11SEC-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        departmentId: department.id,
        programName: 'Security Test Programme',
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
    startDate: new Date().toISOString(),
    expectedEndDate: new Date(Date.now() + 120 * 86400000).toISOString(),
  });
  const placementId = createRes.body?.data?.id;
  if (placementId) cleanupIds.placements.push(placementId);

  await POST(`/placements/${placementId}/status`, coordToken, { status: 'UNDER_REVIEW' });
  await POST(`/placements/${placementId}/status`, coordToken, { status: 'APPROVED' });
  await POST(`/placements/${placementId}/support-letter`, coordToken, {});

  const letter = await prisma.supportLetter.findFirst({ where: { placementId } });
  if (letter) await prisma.supportLetter.delete({ where: { id: letter.id } });

  return placementId;
}

async function activatePlacement(placementId, { studentToken, coordToken }) {
  await POST(`/placements/${placementId}/acceptance`, studentToken, {
    fileName: `acceptance-sec-${placementId}.pdf`,
    mimeType: 'application/pdf',
    fileSize: 1024,
  });
  await POST(`/placements/${placementId}/acceptance/review`,   coordToken, {});
  await POST(`/placements/${placementId}/acceptance/verify`,   coordToken, {});
  const act = await POST(`/placements/${placementId}/acceptance/activate`, coordToken, {});
  return act.body?.data?.status === 'ACTIVE';
}

// ── Cleanup ──────────────────────────────────────────────────────────────────

async function cleanup(prisma) {
  console.log('\nCleaning up security test data...');
  try {
    if (cleanupIds.placements.length) {
      await prisma.placementStatusHistory.deleteMany({
        where: { placementId: { in: cleanupIds.placements } },
      });
      await prisma.supervisorAssignment.deleteMany({
        where: { placementId: { in: cleanupIds.placements } },
      });
      await prisma.placement.deleteMany({ where: { id: { in: cleanupIds.placements } } });
    }
    if (cleanupIds.hodProfiles.length) {
      await prisma.hodProfile.deleteMany({ where: { id: { in: cleanupIds.hodProfiles } } });
    }
    await prisma.placementRequest.deleteMany({
      where: { student: { userId: { in: cleanupIds.users } } },
    });
    await prisma.academicSupervisorProfile.deleteMany({
      where: { userId: { in: cleanupIds.users } },
    });
    await prisma.studentProfile.deleteMany({ where: { userId: { in: cleanupIds.users } } });
    if (cleanupIds.organizations.length) {
      await prisma.organization.deleteMany({ where: { id: { in: cleanupIds.organizations } } });
    }
    await prisma.userRoleAssignment.deleteMany({ where: { userId: { in: cleanupIds.users } } });
    await prisma.user.deleteMany({ where: { id: { in: cleanupIds.users } } });
    console.log('Cleanup done.');
  } catch (e) {
    console.log('Cleanup warning:', e.message);
  }
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const { PrismaClient } = await import('@prisma/client');
  const argon2 = (await import('argon2')).default;
  const prisma = new PrismaClient();

  try {
    console.log('\n=== STAGE 11 FIX — HOD DEPARTMENT ISOLATION SECURITY TESTS ===\n');
    const ts = Date.now();
    const pw = 'TestPass123!';
    const hash = await argon2.hash(pw);

    // ── Resolve academic year & two different departments ────────────────────
    const academicYear = await prisma.academicYear.findFirst({ where: { isActive: true } });
    const allDepts = await prisma.department.findMany({ where: { isActive: true }, take: 3 });
    if (!academicYear || allDepts.length < 2) {
      console.error('Need an active academic year and at least 2 active departments. Seeding required.');
      process.exit(1);
    }
    const deptA = allDepts[0];
    const deptB = allDepts[1];
    console.log(`Using Dept A: ${deptA.code}  Dept B: ${deptB.code}`);

    // ── Users ────────────────────────────────────────────────────────────────
    const mkUser = (first, role) =>
      prisma.user.create({
        data: {
          firstName: first, lastName: 'Sec', email: `${first.toLowerCase()}-sec-${ts}@t.local`,
          passwordHash: hash,
          roleAssignments: { create: { role: { connect: { role } } } },
        },
      });

    const coordinator  = await mkUser('Coord',   'COORDINATOR');
    const hodAUser     = await mkUser('HodA',    'HOD');
    const hodBUser     = await mkUser('HodB',    'HOD');
    const hodNoProfile = await mkUser('HodNP',   'HOD');    // HOD with no HodProfile
    const supA         = await mkUser('SupA',    'ACADEMIC_SUPERVISOR');
    const supB         = await mkUser('SupB',    'ACADEMIC_SUPERVISOR');
    const studA        = await mkUser('StudA',   'STUDENT');
    const studB        = await mkUser('StudB',   'STUDENT');

    cleanupIds.users.push(
      coordinator.id, hodAUser.id, hodBUser.id, hodNoProfile.id,
      supA.id, supB.id, studA.id, studB.id
    );

    // ── HOD Profiles (Dept A → HOD-A, Dept B → HOD-B, no profile for hodNoProfile) ──
    const hodProfileA = await prisma.hodProfile.create({
      data: { userId: hodAUser.id, departmentId: deptA.id, isActive: true },
    });
    const hodProfileB = await prisma.hodProfile.create({
      data: { userId: hodBUser.id, departmentId: deptB.id, isActive: true },
    });
    cleanupIds.hodProfiles.push(hodProfileA.id, hodProfileB.id);

    // ── Academic supervisor profiles ─────────────────────────────────────────
    const aSupA = await prisma.academicSupervisorProfile.create({
      data: { userId: supA.id, departmentId: deptA.id, isActive: true },
    });
    const aSupB = await prisma.academicSupervisorProfile.create({
      data: { userId: supB.id, departmentId: deptB.id, isActive: true },
    });

    // ── Shared organization ──────────────────────────────────────────────────
    const org = await prisma.organization.create({
      data: { name: `SecTestOrg-${ts}`, organizationType: 'COMPANY', city: 'Test', isActive: true },
    });
    cleanupIds.organizations.push(org.id);

    // ── Login helpers ────────────────────────────────────────────────────────
    const login = async (u) =>
      (await POST('/auth/login', null, { email: u.email, password: pw })).body?.data?.accessToken;

    const coordToken   = await login(coordinator);
    const hodAToken    = await login(hodAUser);
    const hodBToken    = await login(hodBUser);
    const hodNPToken   = await login(hodNoProfile);
    const studAToken   = await login(studA);
    const studBToken   = await login(studB);

    assert('Setup: coordinator login', !!coordToken);
    assert('Setup: HOD-A login',       !!hodAToken);
    assert('Setup: HOD-B login',       !!hodBToken);
    assert('Setup: HOD-NP login',      !!hodNPToken);

    // ── Create active placements in DEPT-A and DEPT-B ────────────────────────
    console.log('\n--- PLACEMENT SETUP ---');
    const pA = await createPlacementAtLetterStage(prisma, {
      coordinator, student: studA, org, academicYear, department: deptA,
      studentToken: studAToken, coordToken,
    });
    const pB = await createPlacementAtLetterStage(prisma, {
      coordinator, student: studB, org, academicYear, department: deptB,
      studentToken: studBToken, coordToken,
    });
    assert('Setup: placement A created', !!pA);
    assert('Setup: placement B created', !!pB);

    const actA = await activatePlacement(pA, { studentToken: studAToken, coordToken });
    const actB = await activatePlacement(pB, { studentToken: studBToken, coordToken });
    assert('Setup: placement A activated', actA);
    assert('Setup: placement B activated', actB);

    // ── Propose assignments (coordinator) ────────────────────────────────────
    const propA = await POST('/supervisor-assignments', coordToken, {
      placementId: pA, academicSupervisorId: aSupA.id,
    });
    const propB = await POST('/supervisor-assignments', coordToken, {
      placementId: pB, academicSupervisorId: aSupB.id,
    });
    const propAId = propA.body?.data?.id;
    const propBId = propB.body?.data?.id;
    assert('Setup: proposal A (Dept A) created', propA.status === 201 && !!propAId);
    assert('Setup: proposal B (Dept B) created', propB.status === 201 && !!propBId);

    // ================================================================
    // HOD PROFILE API TESTS
    // ================================================================
    console.log('\n--- HOD PROFILE API TESTS ---');

    // Non-coordinator cannot manage HOD profiles
    const hodCannotCreate = await POST('/hod-profiles', hodAToken, {
      firstName: 'X', lastName: 'Y', email: `xy-${ts}@t.local`,
      departmentId: deptA.id, temporaryPassword: pw,
    });
    assert('HP1: HOD cannot create HOD profile (403)', hodCannotCreate.status === 403);

    const unauthCreate = await POST('/hod-profiles', null, {
      firstName: 'X', lastName: 'Y', email: `xy2-${ts}@t.local`,
      departmentId: deptA.id, temporaryPassword: pw,
    });
    assert('HP2: Unauthenticated cannot create HOD profile (401)', unauthCreate.status === 401);

    // Coordinator can list HOD profiles
    const listProfiles = await GET('/hod-profiles', coordToken);
    assert('HP3: Coordinator lists HOD profiles (200)', listProfiles.status === 200);
    assert('HP4: HOD-A profile appears in list',
      listProfiles.body?.data?.some((p) => p.id === hodProfileA.id));
    assert('HP5: HOD-B profile appears in list',
      listProfiles.body?.data?.some((p) => p.id === hodProfileB.id));

    // Filter by department
    const listByDeptA = await GET(`/hod-profiles?departmentId=${deptA.id}`, coordToken);
    assert('HP6: Filter by deptA returns only deptA profiles',
      listByDeptA.status === 200 &&
      listByDeptA.body?.data?.every((p) => p.department.id === deptA.id));

    // Coordinator can get by ID
    const getProfileA = await GET(`/hod-profiles/${hodProfileA.id}`, coordToken);
    assert('HP7: Coordinator gets HOD-A profile (200)', getProfileA.status === 200);
    assert('HP7: Profile belongs to correct user',
      getProfileA.body?.data?.user?.id === hodAUser.id);

    // Deactivate HOD-A profile (will be used in isolation test below)
    const deactivateA = await PATCH(`/hod-profiles/${hodProfileA.id}/status`, coordToken, { isActive: false });
    assert('HP8: Coordinator deactivates HOD-A profile (200)', deactivateA.status === 200);
    assert('HP8: isActive is false', deactivateA.body?.data?.isActive === false);

    // Reactivate for the rest of the tests
    const reactivateA = await PATCH(`/hod-profiles/${hodProfileA.id}/status`, coordToken, { isActive: true });
    assert('HP9: Coordinator reactivates HOD-A profile (200)', reactivateA.status === 200);
    assert('HP9: isActive is true', reactivateA.body?.data?.isActive === true);

    // ================================================================
    // IDOR SECURITY TESTS — 14 scenarios from spec
    // ================================================================
    console.log('\n--- IDOR / CROSS-DEPARTMENT SECURITY TESTS ---');

    // --- TEST 1: HOD-A approves assignment in OWN department → ALLOWED ---
    const t1 = await POST(`/supervisor-assignments/${propAId}/approve`, hodAToken, {});
    assert('T1: HOD-A approves Assignment-A (own dept) → 200', t1.status === 200);
    assert('T1: Assignment-A is APPROVED', t1.body?.data?.status === 'APPROVED');

    // --- TEST 2: HOD-A rejects — needs a fresh PROPOSED proposal ---
    // Re-propose A (assignment is now APPROVED, so coordinator reassigns)
    const reass = await POST(`/supervisor-assignments/${propAId}/reassign`, coordToken, {
      academicSupervisorId: aSupB.id, notes: 'reassign for reject test',
    });
    assert('T2-setup: Reassignment proposal created', reass.status === 201);
    const reassId = reass.body?.data?.id;

    const t2 = await POST(`/supervisor-assignments/${reassId}/reject`, hodAToken, {
      reason: 'HOD-A rejects reassignment in own dept',
    });
    assert('T2: HOD-A rejects proposal in own dept → 200', t2.status === 200);
    assert('T2: Proposal is REJECTED', t2.body?.data?.status === 'REJECTED');

    // Create a fresh proposal for Dept-A for adjust + further tests
    // pA already has an APPROVED assignment (aSupA) from T1 — use reassign to propose a different supervisor
    const prop2ARaw = await POST(`/supervisor-assignments/${propAId}/reassign`, coordToken, {
      academicSupervisorId: aSupB.id, notes: 'Reassign for adjust test',
    });
    assert('T3-setup: Fresh Dept-A reassignment proposal created', prop2ARaw.status === 201);
    const prop2AId = prop2ARaw.body?.data?.id;

    // --- TEST 3: HOD-A adjusts proposal in OWN department → ALLOWED ---
    const t3 = await POST(`/supervisor-assignments/${prop2AId}/adjust`, hodAToken, {
      academicSupervisorId: aSupA.id, reason: 'HOD-A adjust in own dept',
    });
    assert('T3: HOD-A adjusts Assignment-A (own dept) → 200', t3.status === 200);
    // After adjust: pA has a new APPROVED assignment with aSupA.id

    // Prop B is still PROPOSED — use it for cross-dept tests
    // --- TEST 4: HOD-A approves assignment in DEPT-B → FORBIDDEN ---
    const t4 = await POST(`/supervisor-assignments/${propBId}/approve`, hodAToken, {});
    assert('T4: HOD-A approves Assignment-B (wrong dept) → 403', t4.status === 403);

    // --- TEST 5: HOD-A rejects assignment in DEPT-B → FORBIDDEN ---
    const t5 = await POST(`/supervisor-assignments/${propBId}/reject`, hodAToken, {
      reason: 'should be blocked',
    });
    assert('T5: HOD-A rejects Assignment-B (wrong dept) → 403', t5.status === 403);

    // --- TEST 6: HOD-A adjusts assignment in DEPT-B → FORBIDDEN ---
    const t6 = await POST(`/supervisor-assignments/${propBId}/adjust`, hodAToken, {
      academicSupervisorId: aSupA.id,
    });
    assert('T6: HOD-A adjusts Assignment-B (wrong dept) → 403', t6.status === 403);

    // --- TEST 7: HOD-B approves assignment in DEPT-A → FORBIDDEN ---
    // pA now has an APPROVED assignment (aSupA from T3 adjust). Use reassign to get a fresh PROPOSED.
    const currentApprovedA = await prisma.supervisorAssignment.findFirst({
      where: { placementId: pA, status: 'APPROVED' },
      select: { id: true, academicSupervisorId: true },
    });
    const newSupForCrossTest = currentApprovedA?.academicSupervisorId === aSupA.id ? aSupB.id : aSupA.id;
    const prop3ARaw = currentApprovedA
      ? await POST(`/supervisor-assignments/${currentApprovedA.id}/reassign`, coordToken, {
          academicSupervisorId: newSupForCrossTest, notes: 'Cross-dept HOD-B test',
        })
      : await POST('/supervisor-assignments', coordToken, {
          placementId: pA, academicSupervisorId: aSupB.id,
        });
    const prop3AId = prop3ARaw.body?.data?.id;
    assert('T7-setup: Dept-A proposal for HOD-B cross-test created', prop3ARaw.status === 201);

    const t7 = await POST(`/supervisor-assignments/${prop3AId}/approve`, hodBToken, {});
    assert('T7: HOD-B approves Assignment-A (wrong dept) → 403', t7.status === 403);

    // --- TEST 8: HOD-B rejects assignment in DEPT-A → FORBIDDEN ---
    const t8 = await POST(`/supervisor-assignments/${prop3AId}/reject`, hodBToken, {
      reason: 'should be blocked',
    });
    assert('T8: HOD-B rejects Assignment-A (wrong dept) → 403', t8.status === 403);

    // --- TEST 9: HOD-B adjusts assignment in DEPT-A → FORBIDDEN ---
    const t9 = await POST(`/supervisor-assignments/${prop3AId}/adjust`, hodBToken, {
      academicSupervisorId: aSupB.id,
    });
    assert('T9: HOD-B adjusts Assignment-A (wrong dept) → 403', t9.status === 403);

    // --- TEST 10: HOD-A list — only sees Dept-A assignments ---
    const t10 = await GET('/supervisor-assignments', hodAToken);
    assert('T10: HOD-A list returns 200', t10.status === 200);
    const t10Items = t10.body?.data ?? [];
    const t10OnlyDeptA = t10Items.every(
      (a) => a.placement?.department?.id === deptA.id
    );
    assert('T10: HOD-A list contains only Dept-A assignments', t10OnlyDeptA);
    const t10NoDeptB = t10Items.every(
      (a) => a.placement?.department?.id !== deptB.id
    );
    assert('T10: HOD-A list contains no Dept-B assignments', t10NoDeptB);

    // --- TEST 11: HOD-B list — only sees Dept-B assignments ---
    const t11 = await GET('/supervisor-assignments', hodBToken);
    assert('T11: HOD-B list returns 200', t11.status === 200);
    const t11Items = t11.body?.data ?? [];
    const t11OnlyDeptB = t11Items.every(
      (a) => a.placement?.department?.id === deptB.id
    );
    assert('T11: HOD-B list contains only Dept-B assignments', t11OnlyDeptB);
    const t11NoDeptA = t11Items.every(
      (a) => a.placement?.department?.id !== deptA.id
    );
    assert('T11: HOD-B list contains no Dept-A assignments', t11NoDeptA);

    // --- TEST 12: HOD without HodProfile cannot perform HOD actions ---
    const t12approve = await POST(`/supervisor-assignments/${propBId}/approve`, hodNPToken, {});
    assert('T12: HOD-NP (no profile) approve → 403', t12approve.status === 403);
    const t12reject = await POST(`/supervisor-assignments/${propBId}/reject`, hodNPToken, {
      reason: 'no profile',
    });
    assert('T12: HOD-NP (no profile) reject → 403', t12reject.status === 403);
    const t12list = await GET('/supervisor-assignments', hodNPToken);
    assert('T12: HOD-NP (no profile) list → 403', t12list.status === 403);

    // --- TEST 13: Deactivated HodProfile → HOD actions denied ---
    // Deactivate HOD-A's profile
    await PATCH(`/hod-profiles/${hodProfileA.id}/status`, coordToken, { isActive: false });

    // Use prop3AId if available; otherwise use propBId as a valid assignment that HOD-A
    // would normally be denied on (403 from dept mismatch when active, 403 from inactive profile now)
    const t13TargetId = prop3AId ?? propBId;
    const t13approve = await POST(`/supervisor-assignments/${t13TargetId}/approve`, hodAToken, {});
    assert('T13: Inactive HOD-A profile approve → 403', t13approve.status === 403);
    const t13list = await GET('/supervisor-assignments', hodAToken);
    assert('T13: Inactive HOD-A profile list → 403', t13list.status === 403);

    // Re-activate for any remaining operations
    await PATCH(`/hod-profiles/${hodProfileA.id}/status`, coordToken, { isActive: true });

    // --- TEST 14: Non-HOD user attempts HOD action → FORBIDDEN ---
    // Use coordinator (not a HOD) trying to approve
    const t14 = await POST(`/supervisor-assignments/${propBId}/approve`, coordToken, {});
    assert('T14: Coordinator (non-HOD) approve → 403', t14.status === 403);

    // ================================================================
    // HOD DETAIL (getAssignment) ISOLATION
    // ================================================================
    console.log('\n--- HOD DETAIL VIEW ISOLATION ---');

    // HOD-B can view Dept-B assignment
    const hodBView = await GET(`/supervisor-assignments/${propBId}`, hodBToken);
    assert('DV1: HOD-B views own dept assignment → 200', hodBView.status === 200);

    // HOD-A cannot view Dept-B assignment detail
    const hodAViewB = await GET(`/supervisor-assignments/${propBId}`, hodAToken);
    assert('DV2: HOD-A views Dept-B assignment detail → 403', hodAViewB.status === 403);

    // HOD-B cannot view Dept-A assignment detail (use propAId which is for Dept-A)
    const hodBViewA = await GET(`/supervisor-assignments/${propAId}`, hodBToken);
    assert('DV3: HOD-B views Dept-A assignment detail → 403', hodBViewA.status === 403);

    // ================================================================
    // HOD APPROVE OWN DEPT (Dept-B, HOD-B)
    // ================================================================
    console.log('\n--- HOD-B APPROVES OWN DEPT ---');
    const approveB = await POST(`/supervisor-assignments/${propBId}/approve`, hodBToken, {});
    assert('OD1: HOD-B approves Assignment-B (own dept) → 200', approveB.status === 200);
    assert('OD1: Assignment-B is APPROVED', approveB.body?.data?.status === 'APPROVED');

    // ================================================================
    // HOD CANNOT WIDEN SCOPE VIA QUERY PARAM
    // ================================================================
    console.log('\n--- HOD SCOPE CANNOT BE WIDENED BY QUERY PARAM ---');

    // HOD-A requests list with Dept-B's departmentId in query → still sees only Dept-A
    const t15 = await GET(`/supervisor-assignments?departmentId=${deptB.id}`, hodAToken);
    assert('QP1: HOD-A query with deptB param returns 200', t15.status === 200);
    const t15Items = t15.body?.data ?? [];
    const t15NoDeptB = t15Items.every(
      (a) => a.placement?.department?.id !== deptB.id
    );
    assert('QP2: HOD-A query result contains no Dept-B data despite param', t15NoDeptB);

    // ================================================================
    // REGRESSION — Coordinator still sees all departments
    // ================================================================
    console.log('\n--- COORDINATOR REGRESSION ---');
    const coordAll = await GET('/supervisor-assignments', coordToken);
    assert('REG1: Coordinator list works (200)', coordAll.status === 200);
    // Coordinator should be able to see assignments from both departments
    const coordItems = coordAll.body?.data ?? [];
    const hasDeptA = coordItems.some((a) => a.placement?.department?.id === deptA.id);
    const hasDeptB = coordItems.some((a) => a.placement?.department?.id === deptB.id);
    assert('REG2: Coordinator sees Dept-A assignments', hasDeptA);
    assert('REG3: Coordinator sees Dept-B assignments', hasDeptB);

    const coordByDeptA = await GET(`/supervisor-assignments?departmentId=${deptA.id}`, coordToken);
    assert('REG4: Coordinator filter by deptA works (200)', coordByDeptA.status === 200);

    // Stage 11 existing regression
    const regPlacements = await GET('/placements', coordToken);
    assert('REG5: Stage 09 placements list still works (200)', regPlacements.status === 200);
    const regAcceptance = await GET('/placements/acceptance-submissions', coordToken);
    assert('REG6: Stage 10 acceptance list still works (200)', regAcceptance.status === 200);

  } catch (err) {
    console.error('FATAL ERROR:', err);
    failed++;
  } finally {
    await cleanup(prisma);
    await prisma.$disconnect();
  }

  console.log(`\n=== RESULTS: ${passed} passed, ${failed} failed ===`);
  if (failures.length) {
    console.log('\nFailures:');
    for (const f of failures) console.log(`  - ${f.label}  ${f.detail}`);
  }
  process.exit(failed > 0 ? 1 : 0);
}

main();
