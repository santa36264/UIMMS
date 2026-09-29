/**
 * Stage 09 Integration/Smoke Test Harness
 *
 * Tests: Placement creation, status transitions, support letters, QR verification.
 * Uses disposable test data against the live server; cleans up afterward.
 *
 * Usage: Ensure the server is running, then: node tests/stage09-smoke.mjs
 */

import http from 'node:http';

const BASE = 'http://localhost:5000/api/v1';

// ============================================================
// HTTP helpers
// ============================================================

function request(method, path, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${BASE}${path}`);
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const req = http.request(
      url,
      { method, headers, agent: false },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(data) });
          } catch {
            resolve({ status: res.statusCode, body: data });
          }
        });
        res.on('error', (e) => resolve({ status: 0, body: `RESET: ${e.message}` }));
      }
    );
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

const GET = (p, t) => request('GET', p, { token: t });
const POST = (p, t, b) => request('POST', p, { token: t, body: b });
const PATCH = (p, t, b) => request('PATCH', p, { token: t, body: b });

// ============================================================
// Test state
// ============================================================

let passed = 0;
let failed = 0;
const failures = [];
const cleanupIds = { users: [], organizations: [], placements: [], letters: [] };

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

async function cleanup(prisma) {
  console.log('\nCleaning up test data...');
  try {
    if (cleanupIds.letters.length) {
      await prisma.supportLetter.deleteMany({ where: { id: { in: cleanupIds.letters } } });
    }
    if (cleanupIds.placements.length) {
      await prisma.placementStatusHistory.deleteMany({ where: { placementId: { in: cleanupIds.placements } } });
      await prisma.placement.deleteMany({ where: { id: { in: cleanupIds.placements } } });
    }
    // Cleanup placement requests
    await prisma.placementRequest.deleteMany({ where: { student: { userId: { in: cleanupIds.users } } } });
    if (cleanupIds.organizations.length) {
      await prisma.organization.deleteMany({ where: { id: { in: cleanupIds.organizations } } });
    }
    // Cleanup student profiles
    await prisma.studentProfile.deleteMany({ where: { userId: { in: cleanupIds.users } } });
    // Cleanup role assignments and users
    await prisma.userRoleAssignment.deleteMany({ where: { userId: { in: cleanupIds.users } } });
    await prisma.user.deleteMany({ where: { id: { in: cleanupIds.users } } });
    console.log('Cleanup done.');
  } catch (e) {
    console.log('Cleanup warning:', e.message);
  }
}

// ============================================================
// MAIN
// ============================================================

async function main() {
  const { PrismaClient } = await import('@prisma/client');
  const argon2 = (await import('argon2')).default;
  const prisma = new PrismaClient();

  try {
    console.log('\n=== STAGE 09 SMOKE TESTS ===\n');

    // ── Setup: Create test users ──
    console.log('Setting up test data...');

    const coordinator = await prisma.user.create({
      data: {
        firstName: 'TestCoord',
        lastName: 'Stage09',
        email: `test-coord-s09-${Date.now()}@test.local`,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: {
          create: { role: { connect: { role: 'COORDINATOR' } } },
        },
      },
    });
    cleanupIds.users.push(coordinator.id);

    const student1 = await prisma.user.create({
      data: {
        firstName: 'TestStudent',
        lastName: 'One',
        email: `test-student1-s09-${Date.now()}@test.local`,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: {
          create: { role: { connect: { role: 'STUDENT' } } },
        },
      },
    });
    cleanupIds.users.push(student1.id);

    const student2 = await prisma.user.create({
      data: {
        firstName: 'TestStudent',
        lastName: 'Two',
        email: `test-student2-s09-${Date.now()}@test.local`,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: {
          create: { role: { connect: { role: 'STUDENT' } } },
        },
      },
    });
    cleanupIds.users.push(student2.id);

    // Get active academic year and department
    const academicYear = await prisma.academicYear.findFirst({ where: { isActive: true } });
    const department = await prisma.department.findFirst({ where: { isActive: true } });

    if (!academicYear || !department) {
      console.error('No active academic year or department found in DB. Seeding required.');
      process.exit(1);
    }

    // Create student profiles
    const profile1 = await prisma.studentProfile.create({
      data: {
        userId: student1.id,
        studentId: `STU-S09-001-${Date.now()}`,
        departmentId: department.id,
        programName: 'Computer Engineering',
        academicLevel: 'YEAR_4',
      },
    });

    const profile2 = await prisma.studentProfile.create({
      data: {
        userId: student2.id,
        studentId: `STU-S09-002-${Date.now()}`,
        departmentId: department.id,
        programName: 'Computer Engineering',
        academicLevel: 'YEAR_3',
      },
    });

    // Create test organization
    const org = await prisma.organization.create({
      data: {
        name: `TestOrg-S09-${Date.now()}`,
        organizationType: 'COMPANY',
        city: 'Istanbul',
        isActive: true,
      },
    });
    cleanupIds.organizations.push(org.id);

    // Login coordinator and students
    const coordLogin = await POST('/auth/login', null, {
      email: coordinator.email,
      password: 'TestPass123!',
    });
    const coordToken = coordLogin.body?.data?.accessToken;

    const stud1Login = await POST('/auth/login', null, {
      email: student1.email,
      password: 'TestPass123!',
    });
    const stud1Token = stud1Login.body?.data?.accessToken;

    const stud2Login = await POST('/auth/login', null, {
      email: student2.email,
      password: 'TestPass123!',
    });
    const stud2Token = stud2Login.body?.data?.accessToken;

    assert('Coordinator login succeeds', coordToken);
    assert('Student1 login succeeds', stud1Token);
    assert('Student2 login succeeds', stud2Token);

    // ============================================================
    // PLACEMENT TESTS
    // ============================================================
    console.log('\n--- PLACEMENT TESTS ---');

    // 1. Create a student-found placement request and approve it
    const req1 = await POST('/placement-requests', stud1Token, {
      academicYearId: academicYear.id,
      departmentId: department.id,
      organizationId: org.id,
      reason: 'Test placement request for Stage 09',
    });
    assert('Placement request created', req1.status === 201, JSON.stringify(req1.body));
    const requestId = req1.body?.data?.id;

    // Submit
    const sub1 = await POST(`/placement-requests/${requestId}/submit`, stud1Token, {});
    assert('Placement request submitted', sub1.status === 200, JSON.stringify(sub1.body));

    // Start review
    const rev1 = await POST(`/placement-requests/${requestId}/start-review`, coordToken, {});
    assert('Placement request review started', rev1.status === 200, JSON.stringify(rev1.body));

    // Approve
    const app1 = await POST(`/placement-requests/${requestId}/approve`, coordToken, {});
    assert('Placement request approved', app1.status === 200, JSON.stringify(app1.body));

    // 2. Create placement from approved request
    const startDate = new Date().toISOString();
    const endDate = new Date(Date.now() + 120 * 86400000).toISOString();

    const createRes = await POST('/placements/from-request', coordToken, {
      placementRequestId: requestId,
      startDate,
      expectedEndDate: endDate,
    });
    assert('Placement created from approved request', createRes.status === 201, JSON.stringify(createRes.body));
    const placementId = createRes.body?.data?.id;
    if (placementId) cleanupIds.placements.push(placementId);

    // 3. Verify placement details
    const detail = await GET(`/placements/${placementId}`, coordToken);
    assert('Placement detail retrieved', detail.status === 200, JSON.stringify(detail.body));
    assert('Placement has correct student', detail.body?.data?.studentId === profile1.id);
    assert('Placement has correct organization', detail.body?.data?.organizationId === org.id);
    assert('Placement has REQUESTED status', detail.body?.data?.status === 'REQUESTED');

    // 4. Student can view own placement
    const studDetail = await GET(`/placements/${placementId}`, stud1Token);
    assert('Student can view own placement', studDetail.status === 200);

    // 5. Student2 cannot view student1 placement
    const stud2Detail = await GET(`/placements/${placementId}`, stud2Token);
    assert('Student2 cannot view student1 placement (404)', stud2Detail.status === 404);

    // 6. Non-coordinator cannot create placement directly
    const studCreate = await POST('/placements', stud1Token, {
      studentId: profile1.id,
      organizationId: org.id,
      academicYearId: academicYear.id,
      departmentId: department.id,
      startDate,
      expectedEndDate: endDate,
    });
    assert('Student cannot create placement (403)', studCreate.status === 403);

    // 7. List placements as coordinator
    const listRes = await GET('/placements', coordToken);
    assert('Coordinator can list placements', listRes.status === 200);
    assert('Placement list contains our placement', listRes.body?.data?.length > 0);

    // 8. Student lists own placements
    const studList = await GET('/placements', stud1Token);
    assert('Student can list own placements', studList.status === 200);

    // 9. Status history exists
    const history = await GET(`/placements/${placementId}/status-history`, coordToken);
    assert('Status history retrieved', history.status === 200);
    assert('Initial status history recorded', history.body?.data?.length > 0);

    // 10. Status transition: REQUESTED -> UNDER_REVIEW
    const trans1 = await POST(`/placements/${placementId}/status`, coordToken, {
      status: 'UNDER_REVIEW',
      reason: 'Starting review',
    });
    assert('Transition REQUESTED -> UNDER_REVIEW', trans1.status === 200);
    assert('Status is UNDER_REVIEW', trans1.body?.data?.status === 'UNDER_REVIEW');

    // 11. Status transition: UNDER_REVIEW -> APPROVED
    const trans2 = await POST(`/placements/${placementId}/status`, coordToken, {
      status: 'APPROVED',
      reason: 'Placement approved',
    });
    assert('Transition UNDER_REVIEW -> APPROVED', trans2.status === 200);
    assert('Status is APPROVED', trans2.body?.data?.status === 'APPROVED');

    // 12. Invalid transition returns error
    const badTrans = await POST(`/placements/${placementId}/status`, coordToken, {
      status: 'ACTIVE',
    });
    assert('Invalid transition rejected', badTrans.status === 409, JSON.stringify(badTrans.body));

    // 13. HOD cannot transition (unless has permission - check actual)
    // Create an HOD user
    const hod = await prisma.user.create({
      data: {
        firstName: 'TestHOD',
        lastName: 'Stage09',
        email: `test-hod-s09-${Date.now()}@test.local`,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: {
          create: { role: { connect: { role: 'HOD' } } },
        },
      },
    });
    cleanupIds.users.push(hod.id);
    const hodLogin = await POST('/auth/login', null, { email: hod.email, password: 'TestPass123!' });
    const hodToken = hodLogin.body?.data?.accessToken;

    // 14. Duplicate active placement rejected
    const dupCreate = await POST('/placements/from-request', coordToken, {
      placementRequestId: requestId,
    });
    assert('Cannot create placement for same student while active', dupCreate.status === 409 || dupCreate.status === 422);

    // 15. Transition to LETTER_GENERATED (prepare for support letter)
    const trans3 = await POST(`/placements/${placementId}/status`, coordToken, {
      status: 'LETTER_GENERATED',
      reason: 'About to generate letter',
    });
    // This should fail because we need COMPANY_ACCEPTED or ACTIVE first
    // Actually the workflow says APPROVED -> LETTER_GENERATED, so this should work
    assert('Transition APPROVED -> LETTER_GENERATED', trans3.status === 200, JSON.stringify(trans3.body));

    // ============================================================
    // SUPPORT LETTER TESTS
    // ============================================================
    console.log('\n--- SUPPORT LETTER TESTS ---');

    // We need to reset status back to APPROVED to test letter generation properly
    // Actually let's test with a fresh placement for letter generation
    // First create another approved request for student2
    const req2 = await POST('/placement-requests', stud2Token, {
      academicYearId: academicYear.id,
      departmentId: department.id,
      organizationId: org.id,
    });
    const req2Id = req2.body?.data?.id;
    await POST(`/placement-requests/${req2Id}/submit`, stud2Token, {});
    await POST(`/placement-requests/${req2Id}/start-review`, coordToken, {});
    await POST(`/placement-requests/${req2Id}/approve`, coordToken, {});

    const createRes2 = await POST('/placements/from-request', coordToken, {
      placementRequestId: req2Id,
      startDate,
      expectedEndDate: endDate,
    });
    const placementId2 = createRes2.body?.data?.id;
    if (placementId2) cleanupIds.placements.push(placementId2);

    // Transition placement2 to APPROVED
    await POST(`/placements/${placementId2}/status`, coordToken, { status: 'UNDER_REVIEW' });
    await POST(`/placements/${placementId2}/status`, coordToken, { status: 'APPROVED' });

    // 16. Generate support letter
    const genLetter = await POST(`/placements/${placementId2}/support-letter`, coordToken, {});
    assert('Support letter generated', genLetter.status === 201, JSON.stringify(genLetter.body));
    const letterId = genLetter.body?.data?.id;
    const qrToken = genLetter.body?.data?.qrToken;
    if (letterId) cleanupIds.letters.push(letterId);

    assert('Letter has letterNumber', !!genLetter.body?.data?.letterNumber);
    assert('Letter has qrToken', !!qrToken);
    const letterNumber = genLetter.body?.data?.letterNumber;
    assert('Letter has status GENERATED', genLetter.body?.data?.status === 'GENERATED');
    assert('PDF info included', !!genLetter.body?.data?.pdfFile);

    // 17. Duplicate letter returns 409
    const dupLetter = await POST(`/placements/${placementId2}/support-letter`, coordToken, {});
    assert('Duplicate support letter returns 409', dupLetter.status === 409, JSON.stringify(dupLetter.body));

    // 18. Student can view own support letter
    const studLetter = await GET(`/placements/${placementId2}/support-letter`, stud1Token);
    // Student1 doesn't own placement2 (student2 does), so should be 404
    assert('Student1 cannot view student2 support letter (404)', studLetter.status === 404);

    const stud2Letter = await GET(`/placements/${placementId2}/support-letter`, stud2Token);
    assert('Student2 can view own support letter', stud2Letter.status === 200);

    // 19. Coordinator can view support letter
    const coordLetter = await GET(`/placements/${placementId2}/support-letter`, coordToken);
    assert('Coordinator can view support letter', coordLetter.status === 200);

    // 20. Placement status is LETTER_GENERATED after letter generation
    const detailAfterLetter = await GET(`/placements/${placementId2}`, coordToken);
    assert('Placement status is LETTER_GENERATED', detailAfterLetter.body?.data?.status === 'LETTER_GENERATED');

    // 21. Invalid placement for letter
    const fakeId = '00000000-0000-0000-0000-000000000000';
    const invalidLetter = await POST(`/placements/${fakeId}/support-letter`, coordToken, {});
    assert('Invalid placement returns 404 for letter', invalidLetter.status === 404);

    // 22. Letter with non-approved placement fails
    // Reset placement1 to DRAFT via transition (can't go backwards, need a new placement)
    // Instead test that DRAFT placement rejects letter generation
    const req3 = await POST('/placement-requests', stud1Token, {
      academicYearId: academicYear.id,
      departmentId: department.id,
      organizationId: org.id,
    });
    const req3Id = req3.body?.data?.id;
    await POST(`/placement-requests/${req3Id}/submit`, stud1Token, {});
    await POST(`/placement-requests/${req3Id}/start-review`, coordToken, {});
    await POST(`/placement-requests/${req3Id}/approve`, coordToken, {});

    const createRes3 = await POST('/placements/from-request', coordToken, {
      placementRequestId: req3Id,
      startDate,
      expectedEndDate: endDate,
    });
    const placementId3 = createRes3.body?.data?.id;
    if (placementId3) cleanupIds.placements.push(placementId3);
    // This creates in REQUESTED status — not APPROVED, so letter gen should fail
    const draftLetter = await POST(`/placements/${placementId3}/support-letter`, coordToken, {});
    assert('Letter generation fails for non-approved placement', draftLetter.status === 422, JSON.stringify(draftLetter.body));

    // ============================================================
    // PUBLIC VERIFICATION TESTS
    // ============================================================
    console.log('\n--- PUBLIC QR VERIFICATION TESTS ---');

    // 23. Valid QR token verification (no auth)
    const verify = await GET(`/public/support-letters/${qrToken}`);
    assert('Public verification succeeds for valid token', verify.status === 200);
    assert('Verification returns valid: true', verify.body?.data?.valid === true);
    assert('Verification includes letterNumber', !!verify.body?.data?.letterNumber);
    assert('Verification includes organization', !!verify.body?.data?.organization);
    assert('Verification does NOT include student PII', !verify.body?.data?.studentId);
    assert('Verification does NOT include email', !verify.body?.data?.email);

    // 24. Invalid QR token returns valid: false
    const badVerify = await GET('/public/support-letters/invalid-token-12345');
    assert('Invalid token returns valid: false', badVerify.status === 200);
    assert('Invalid token valid: false', badVerify.body?.data?.valid === false);

    // 25. Letter number is accepted as a verification code
    const verifyByNumber = await GET(`/public/support-letters/${letterNumber}`);
    assert('Letter number verification succeeds', verifyByNumber.status === 200);
    assert('Letter number returns valid: true', verifyByNumber.body?.data?.valid === true);
    assert(
      'Letter number resolves to the same letter as the QR token',
      verifyByNumber.body?.data?.letterNumber === verify.body?.data?.letterNumber
    );
    assert(
      'Letter number resolves to the same organization as the QR token',
      verifyByNumber.body?.data?.organization === verify.body?.data?.organization
    );

    // 26. Letter number lookup is case-insensitive
    const verifyLower = await GET(
      `/public/support-letters/${encodeURIComponent(letterNumber.toLowerCase())}`
    );
    assert('Lowercase letter number still verifies', verifyLower.body?.data?.valid === true);

    // 27. Surrounding whitespace is tolerated
    const verifyPadded = await GET(
      `/public/support-letters/${encodeURIComponent(`  ${letterNumber}  `)}`
    );
    assert('Padded letter number still verifies', verifyPadded.body?.data?.valid === true);

    // 28. A different existing letter number must not match this letter
    const wrongNumber = letterNumber.replace(/(\d)$/, (d) => (d === '9' ? '8' : '9'));
    const verifyWrong = await GET(`/public/support-letters/${wrongNumber}`);
    if (verifyWrong.body?.data?.valid === true) {
      assert(
        'Wrong letter number does not resolve to this letter',
        verifyWrong.body?.data?.letterNumber !== letterNumber
      );
    } else {
      assert('Wrong letter number returns valid: false', verifyWrong.body?.data?.valid === false);
    }

    // 29. A letter number for a letter that does not exist returns valid: false
    const missingNumber = await GET('/public/support-letters/SL-1999-99999');
    assert('Unknown letter number returns valid: false', missingNumber.body?.data?.valid === false);

    // 30. Empty token returns 422
    const emptyVerify = await GET('/public/support-letters/');
    // This might 404 (route not matched) or 422
    assert('Empty token handled', emptyVerify.status === 404 || emptyVerify.status === 422);

    // ============================================================
    // AUDIT TESTS
    // ============================================================
    console.log('\n--- AUDIT TESTS ---');

    const auditLogs = await prisma.auditLog.findMany({
      where: {
        userId: coordinator.id,
        entityType: 'Placement',
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });
    assert('Audit events exist for placement actions', auditLogs.length > 0);

    const letterAudit = await prisma.auditLog.findMany({
      where: {
        entityType: 'SupportLetter',
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });
    assert('Audit events exist for support letter generation', letterAudit.length > 0);

    // ============================================================
    // HISTORICAL PLACEMENT TEST
    // ============================================================
    console.log('\n--- HISTORICAL DATA TESTS ---');

    // Complete a placement and verify it remains in history
    const transComplete = await POST(`/placements/${placementId}/status`, coordToken, {
      status: 'APPROVED',
    });
    // placement1 is already LETTER_GENERATED from earlier test; can't go back to APPROVED
    // Let's check the status history preserves all transitions
    const fullHistory = await GET(`/placements/${placementId}/status-history`, coordToken);
    assert('Multiple status history entries preserved', fullHistory.body?.data?.length >= 3);

    // ============================================================
    // DIFFERENT DEPARTMENTS SAME ORG
    // ============================================================
    console.log('\n--- CROSS-DEPARTMENT ORG TEST ---');

    // Both students have placements at the same org
    assert('Different students can share the same organization',
      createRes.body?.data?.organizationId === createRes2.body?.data?.organizationId);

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
    for (const f of failures) {
      console.log(`  - ${f.label}  ${f.detail}`);
    }
  }
  process.exit(failed > 0 ? 1 : 0);
}

main();
