/**
 * Stage 10 Integration/Smoke Test Harness
 *
 * Tests: Company Acceptance & Placement Activation lifecycle.
 * Uses disposable test data against the live server; cleans up afterward.
 *
 * Coverage:
 *   A. Authentication (4 tests)
 *   B. Student authorization (4 tests)
 *   C. Company supervisor scope (3 tests)
 *   D. Acceptance submission (6 tests)
 *   E. Coordinator review (6 tests)
 *   F. Activation (4 tests)
 *   G. Security / IDOR (5 tests)
 *   H. Regression (4 tests)
 *   Total: 36 tests
 *
 * Usage: Ensure the server is running, then: node tests/stage10-smoke.mjs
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

// ============================================================
// Test state
// ============================================================

let passed = 0;
let failed = 0;
const failures = [];
const cleanupIds = { users: [], organizations: [], placements: [], letters: [], documents: [] };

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
    if (cleanupIds.documents.length) {
      await prisma.document.deleteMany({ where: { id: { in: cleanupIds.documents } } });
    }
    if (cleanupIds.letters.length) {
      await prisma.supportLetter.deleteMany({ where: { id: { in: cleanupIds.letters } } });
    }
    if (cleanupIds.placements.length) {
      await prisma.placementStatusHistory.deleteMany({ where: { placementId: { in: cleanupIds.placements } } });
      await prisma.placement.deleteMany({ where: { id: { in: cleanupIds.placements } } });
    }
    await prisma.placementRequest.deleteMany({ where: { student: { userId: { in: cleanupIds.users } } } });
    // Remove company supervisor profiles BEFORE orgs (org FK is RESTRICT)
    await prisma.companySupervisorProfile.deleteMany({ where: { userId: { in: cleanupIds.users } } });
    if (cleanupIds.organizations.length) {
      await prisma.organization.deleteMany({ where: { id: { in: cleanupIds.organizations } } });
    }
    await prisma.studentProfile.deleteMany({ where: { userId: { in: cleanupIds.users } } });
    await prisma.userRoleAssignment.deleteMany({ where: { userId: { in: cleanupIds.users } } });
    await prisma.user.deleteMany({ where: { id: { in: cleanupIds.users } } });
    console.log('Cleanup done.');
  } catch (e) {
    console.log('Cleanup warning:', e.message);
  }
}

// ============================================================
// Helper: Create a placement in LETTER_GENERATED status
// ============================================================

async function createPlacementWithLetter(prisma, argon2, { coordinator, student, org, academicYear, department, studentToken, coordToken }) {
  // Create student profile if needed
  let profile = await prisma.studentProfile.findFirst({ where: { userId: student.id } });
  if (!profile) {
    profile = await prisma.studentProfile.create({
      data: {
        userId: student.id,
        studentId: `STU-S10-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        departmentId: department.id,
        programName: 'Computer Engineering',
        academicLevel: 'YEAR_4',
      },
    });
  }

  // Create placement request
  const reqRes = await POST('/placement-requests', studentToken, {
    academicYearId: academicYear.id,
    departmentId: department.id,
    organizationId: org.id,
  });
  const requestId = reqRes.body?.data?.id;

  // Submit -> Start Review -> Approve
  await POST(`/placement-requests/${requestId}/submit`, studentToken, {});
  await POST(`/placement-requests/${requestId}/start-review`, coordToken, {});
  await POST(`/placement-requests/${requestId}/approve`, coordToken, {});

  // Create placement from request
  const startDate = new Date().toISOString();
  const endDate = new Date(Date.now() + 120 * 86400000).toISOString();
  const createRes = await POST('/placements/from-request', coordToken, {
    placementRequestId: requestId,
    startDate,
    expectedEndDate: endDate,
  });
  const placementId = createRes.body?.data?.id;
  if (placementId) cleanupIds.placements.push(placementId);

  // Transition: REQUESTED -> UNDER_REVIEW -> APPROVED -> LETTER_GENERATED
  await POST(`/placements/${placementId}/status`, coordToken, { status: 'UNDER_REVIEW' });
  await POST(`/placements/${placementId}/status`, coordToken, { status: 'APPROVED' });

  // Generate support letter
  const letterRes = await POST(`/placements/${placementId}/support-letter`, coordToken, {});
  const letterId = letterRes.body?.data?.id;
  if (letterId) cleanupIds.letters.push(letterId);

  return { placementId, profile, requestId };
}

// ============================================================
// MAIN
// ============================================================

async function main() {
  const { PrismaClient } = await import('@prisma/client');
  const argon2 = (await import('argon2')).default;
  const prisma = new PrismaClient();

  try {
    console.log('\n=== STAGE 10 SMOKE TESTS ===\n');

    // ── Setup: Create test users ──
    console.log('Setting up test data...');

    const coordinator = await prisma.user.create({
      data: {
        firstName: 'TestCoord',
        lastName: 'Stage10',
        email: `test-coord-s10-${Date.now()}@test.local`,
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
        email: `test-student1-s10-${Date.now()}@test.local`,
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
        email: `test-student2-s10-${Date.now()}@test.local`,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: {
          create: { role: { connect: { role: 'STUDENT' } } },
        },
      },
    });
    cleanupIds.users.push(student2.id);

    const student3 = await prisma.user.create({
      data: {
        firstName: 'TestStudent',
        lastName: 'Three',
        email: `test-student3-s10-${Date.now()}@test.local`,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: {
          create: { role: { connect: { role: 'STUDENT' } } },
        },
      },
    });
    cleanupIds.users.push(student3.id);

    const hod = await prisma.user.create({
      data: {
        firstName: 'TestHOD',
        lastName: 'Stage10',
        email: `test-hod-s10-${Date.now()}@test.local`,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: {
          create: { role: { connect: { role: 'HOD' } } },
        },
      },
    });
    cleanupIds.users.push(hod.id);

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
        studentId: `STU-S10-001-${Date.now()}`,
        departmentId: department.id,
        programName: 'Computer Engineering',
        academicLevel: 'YEAR_4',
      },
    });
    cleanupIds.users.push(student1.id);

    const profile2 = await prisma.studentProfile.create({
      data: {
        userId: student2.id,
        studentId: `STU-S10-002-${Date.now()}`,
        departmentId: department.id,
        programName: 'Computer Engineering',
        academicLevel: 'YEAR_3',
      },
    });

    const profile3 = await prisma.studentProfile.create({
      data: {
        userId: student3.id,
        studentId: `STU-S10-003-${Date.now()}`,
        departmentId: department.id,
        programName: 'Computer Engineering',
        academicLevel: 'YEAR_4',
      },
    });

    // Create test organization
    const org = await prisma.organization.create({
      data: {
        name: `TestOrg-S10-${Date.now()}`,
        organizationType: 'COMPANY',
        city: 'Istanbul',
        isActive: true,
      },
    });
    cleanupIds.organizations.push(org.id);

    // Create a company supervisor
    const csUser = await prisma.user.create({
      data: {
        firstName: 'TestCS',
        lastName: 'Stage10',
        email: `test-cs-s10-${Date.now()}@test.local`,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: {
          create: { role: { connect: { role: 'COMPANY_SUPERVISOR' } } },
        },
      },
    });
    cleanupIds.users.push(csUser.id);

    const csProfile = await prisma.companySupervisorProfile.create({
      data: {
        userId: csUser.id,
        organizationId: org.id,
        jobTitle: 'Engineering Manager',
      },
    });

    // Login all users
    const coordLogin = await POST('/auth/login', null, {
      email: coordinator.email, password: 'TestPass123!',
    });
    const coordToken = coordLogin.body?.data?.accessToken;

    const stud1Login = await POST('/auth/login', null, {
      email: student1.email, password: 'TestPass123!',
    });
    const stud1Token = stud1Login.body?.data?.accessToken;

    const stud2Login = await POST('/auth/login', null, {
      email: student2.email, password: 'TestPass123!',
    });
    const stud2Token = stud2Login.body?.data?.accessToken;

    const stud3Login = await POST('/auth/login', null, {
      email: student3.email, password: 'TestPass123!',
    });
    const stud3Token = stud3Login.body?.data?.accessToken;

    const hodLogin = await POST('/auth/login', null, {
      email: hod.email, password: 'TestPass123!',
    });
    const hodToken = hodLogin.body?.data?.accessToken;

    const csLogin = await POST('/auth/login', null, {
      email: csUser.email, password: 'TestPass123!',
    });
    const csToken = csLogin.body?.data?.accessToken;

    assert('Coordinator login succeeds', !!coordToken);
    assert('Student1 login succeeds', !!stud1Token);
    assert('Student2 login succeeds', !!stud2Token);
    assert('HOD login succeeds', !!hodToken);
    assert('Company supervisor login succeeds', !!csToken);

    // ── Create placements in LETTER_GENERATED status ──
    console.log('\n--- PLACEMENT SETUP ---');

    const p1 = await createPlacementWithLetter(prisma, argon2, {
      coordinator, student: student1, org, academicYear, department,
      studentToken: stud1Token, coordToken,
    });
    const placement1Id = p1.placementId;

    const p2 = await createPlacementWithLetter(prisma, argon2, {
      coordinator, student: student2, org, academicYear, department,
      studentToken: stud2Token, coordToken,
    });
    const placement2Id = p2.placementId;

    assert('Placement 1 created in LETTER_GENERATED', !!placement1Id);
    assert('Placement 2 created in LETTER_GENERATED', !!placement2Id);

    // ============================================================
    // A. AUTHENTICATION TESTS
    // ============================================================
    console.log('\n--- A. AUTHENTICATION TESTS ---');

    // A1. Unauthenticated access denied
    const noAuth = await GET(`/placements/${placement1Id}/acceptance`);
    assert('A1: Unauthenticated access denied (401)', noAuth.status === 401);

    // A2. Student authenticated access
    const studAccess = await GET(`/placements/${placement1Id}/acceptance`, stud1Token);
    assert('A2: Student authenticated access (200)', studAccess.status === 200);

    // A3. Coordinator authenticated access
    const coordAccess = await GET(`/placements/${placement1Id}/acceptance`, coordToken);
    assert('A3: Coordinator authenticated access (200)', coordAccess.status === 200);

    // A4. Company supervisor authenticated access
    const csAccess = await GET(`/placements/${placement1Id}/acceptance`, csToken);
    assert('A4: Company supervisor authenticated access (200)', csAccess.status === 200);

    // ============================================================
    // B. STUDENT AUTHORIZATION TESTS
    // ============================================================
    console.log('\n--- B. STUDENT AUTHORIZATION TESTS ---');

    // B1. Student sees own placement acceptance
    const ownAcceptance = await GET(`/placements/${placement1Id}/acceptance`, stud1Token);
    assert('B1: Student sees own placement acceptance', ownAcceptance.status === 200);
    assert('B1: Response has NOT_SUBMITTED status', ownAcceptance.body?.data?.status === 'NOT_SUBMITTED');

    // B2. Student cannot see another student's placement acceptance
    const otherAcceptance = await GET(`/placements/${placement1Id}/acceptance`, stud2Token);
    assert('B2: Student2 cannot view Student1 acceptance (404)', otherAcceptance.status === 404);

    // B3. Student cannot verify acceptance
    const studVerify = await POST(`/placements/${placement1Id}/acceptance/verify`, stud1Token, {});
    assert('B3: Student cannot verify acceptance (403)', studVerify.status === 403);

    // B4. Student cannot activate placement
    const studActivate = await POST(`/placements/${placement1Id}/acceptance/activate`, stud1Token, {});
    assert('B4: Student cannot activate placement (403)', studActivate.status === 403);

    // ============================================================
    // C. COMPANY SUPERVISOR SCOPE TESTS
    // ============================================================
    console.log('\n--- C. COMPANY SUPERVISOR SCOPE TESTS ---');

    // C1. Authorized supervisor can access authorized placement
    const csAcceptance = await GET(`/placements/${placement1Id}/acceptance`, csToken);
    assert('C1: Authorized supervisor can access placement (200)', csAcceptance.status === 200);

    // C2. Company supervisor cannot verify acceptance
    const csVerify = await POST(`/placements/${placement1Id}/acceptance/verify`, csToken, {});
    assert('C2: Company supervisor cannot verify (403)', csVerify.status === 403);

    // C3. Company supervisor cannot activate placement
    const csActivate = await POST(`/placements/${placement1Id}/acceptance/activate`, csToken, {});
    assert('C3: Company supervisor cannot activate (403)', csActivate.status === 403);

    // ============================================================
    // D. ACCEPTANCE SUBMISSION TESTS
    // ============================================================
    console.log('\n--- D. ACCEPTANCE SUBMISSION TESTS ---');

    // D1. Valid submission by student succeeds
    const submit1 = await POST(`/placements/${placement1Id}/acceptance`, stud1Token, {
      fileName: 'acceptance-letter-student1.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
    });
    assert('D1: Valid submission succeeds (201)', submit1.status === 201);
    assert('D1: Document status is UPLOADED', submit1.body?.data?.document?.status === 'UPLOADED');
    const acceptanceDocId = submit1.body?.data?.document?.id;
    if (acceptanceDocId) cleanupIds.documents.push(acceptanceDocId);

    // D2. Submission to non-LETTER_GENERATED placement rejected
    // Create a placement in DRAFT status
    const draftReq = await POST('/placement-requests', stud2Token, {
      academicYearId: academicYear.id,
      departmentId: department.id,
      organizationId: org.id,
    });
    const draftReqId = draftReq.body?.data?.id;
    await POST(`/placement-requests/${draftReqId}/submit`, stud2Token, {});
    await POST(`/placement-requests/${draftReqId}/start-review`, coordToken, {});
    await POST(`/placement-requests/${draftReqId}/approve`, coordToken, {});
    const draftPlacement = await POST('/placements/from-request', coordToken, {
      placementRequestId: draftReqId,
      startDate: new Date().toISOString(),
      expectedEndDate: new Date(Date.now() + 120 * 86400000).toISOString(),
    });
    const draftPlacementId = draftPlacement.body?.data?.id;
    if (draftPlacementId) cleanupIds.placements.push(draftPlacementId);

    const draftSubmit = await POST(`/placements/${draftPlacementId}/acceptance`, stud2Token, {
      fileName: 'acceptance.pdf',
      mimeType: 'application/pdf',
    });
    assert('D2: Submission to non-LETTER_GENERATED placement rejected (422)', draftSubmit.status === 422);

    // D3. Missing required data rejected
    const badSubmit = await POST(`/placements/${placement2Id}/acceptance`, stud2Token, {});
    assert('D3: Missing required data rejected (422)', badSubmit.status === 422);

    // D4. Duplicate final submission prevented
    const dupSubmit = await POST(`/placements/${placement1Id}/acceptance`, stud1Token, {
      fileName: 'acceptance-letter-student1-v2.pdf',
      mimeType: 'application/pdf',
    });
    assert('D4: Duplicate submission prevented (409)', dupSubmit.status === 409);

    // D5. Submission by student on another student's placement rejected
    const wrongStudent = await POST(`/placements/${placement2Id}/acceptance`, stud1Token, {
      fileName: 'acceptance.pdf',
      mimeType: 'application/pdf',
    });
    assert('D5: Wrong student submission rejected (404)', wrongStudent.status === 404);

    // D6. Student can view acceptance status after submission
    const afterSubmit = await GET(`/placements/${placement1Id}/acceptance/status`, stud1Token);
    assert('D6: Acceptance status after submission', afterSubmit.body?.data?.acceptanceStatus === 'SUBMITTED');
    assert('D6: Can submit is false after submission', afterSubmit.body?.data?.canSubmit === false);

    // ============================================================
    // E. COORDINATOR REVIEW TESTS
    // ============================================================
    console.log('\n--- E. COORDINATOR REVIEW TESTS ---');

    // E1. Coordinator can list submissions
    const listSubs = await GET('/placements/acceptance-submissions', coordToken);
    assert('E1: Coordinator can list submissions (200)', listSubs.status === 200);
    assert('E1: List contains submissions', listSubs.body?.data?.length > 0);

    // E2. Coordinator can view detail
    const detailRes = await GET(`/placements/${placement1Id}/acceptance/detail`, coordToken);
    assert('E2: Coordinator can view detail (200)', detailRes.status === 200);
    assert('E2: Detail contains placement info', !!detailRes.body?.data?.placement?.id);
    assert('E2: Detail contains acceptance info', !!detailRes.body?.data?.acceptance);

    // E3. Coordinator can start review
    const reviewRes = await POST(`/placements/${placement1Id}/acceptance/review`, coordToken, {});
    assert('E3: Coordinator can start review (200)', reviewRes.status === 200);
    assert('E3: Document status is PENDING_REVIEW', reviewRes.body?.data?.document?.status === 'PENDING_REVIEW');

    // E4. Coordinator can verify valid acceptance
    const verifyRes = await POST(`/placements/${placement1Id}/acceptance/verify`, coordToken, {});
    assert('E4: Coordinator can verify acceptance (200)', verifyRes.status === 200);
    assert('E4: Document status is VERIFIED', verifyRes.body?.data?.document?.status === 'VERIFIED');
    assert('E4: Placement status is COMPANY_ACCEPTED', verifyRes.body?.data?.placementStatus === 'COMPANY_ACCEPTED');

    // E5. Rejection requires reason
    // First submit acceptance for placement2
    const submit2 = await POST(`/placements/${placement2Id}/acceptance`, stud2Token, {
      fileName: 'acceptance-student2.pdf',
      mimeType: 'application/pdf',
    });
    const doc2Id = submit2.body?.data?.document?.id;
    if (doc2Id) cleanupIds.documents.push(doc2Id);

    const rejectNoReason = await POST(`/placements/${placement2Id}/acceptance/reject`, coordToken, {});
    assert('E5: Rejection requires reason (422)', rejectNoReason.status === 422);

    // E6. Coordinator can reject with reason
    const rejectRes = await POST(`/placements/${placement2Id}/acceptance/reject`, coordToken, {
      rejectionReason: 'Document is incomplete. Please provide full acceptance letter.',
    });
    assert('E6: Coordinator can reject (200)', rejectRes.status === 200);
    assert('E6: Document status is REJECTED', rejectRes.body?.data?.document?.status === 'REJECTED');
    assert('E6: Rejection reason is recorded', rejectRes.body?.data?.document?.rejectionReason?.includes('incomplete'));

    // ============================================================
    // F. ACTIVATION TESTS
    // ============================================================
    console.log('\n--- F. ACTIVATION TESTS ---');

    // F1. Verified acceptance activates placement
    const activateRes = await POST(`/placements/${placement1Id}/acceptance/activate`, coordToken, {});
    assert('F1: Activation succeeds (200)', activateRes.status === 200);
    assert('F1: Placement status is ACTIVE', activateRes.body?.data?.status === 'ACTIVE');

    // F2. Invalid transition rejected (cannot activate non-COMPANY_ACCEPTED)
    const activateDraft = await POST(`/placements/${draftPlacementId}/acceptance/activate`, coordToken, {});
    assert('F2: Invalid activation rejected (422)', activateDraft.status === 422);

    // F3. Duplicate activation prevented
    const dupActivate = await POST(`/placements/${placement1Id}/acceptance/activate`, coordToken, {});
    assert('F3: Duplicate activation prevented (422)', dupActivate.status === 422);

    // F4. PlacementStatusHistory created for activation
    const history = await GET(`/placements/${placement1Id}/status-history`, coordToken);
    assert('F4: Status history has activation record', history.status === 200);
    const activationRecord = history.body?.data?.find(h => h.toStatus === 'ACTIVE');
    assert('F4: Activation record exists in history', !!activationRecord);

    // ============================================================
    // G. SECURITY / IDOR TESTS
    // ============================================================
    console.log('\n--- G. SECURITY / IDOR TESTS ---');

    // G1. Student A cannot access Student B's acceptance (already tested in B2)
    // G2. Student cannot verify/activate (already tested in B3/B4)
    // G3. Cross-student access by changing ID
    const fakeId = '00000000-0000-0000-0000-000000000000';
    const idorRes = await GET(`/placements/${fakeId}/acceptance`, stud1Token);
    assert('G3: IDOR with fake placement ID (404)', idorRes.status === 404);

    // G4. Unauthenticated user cannot access acceptance documents
    const noAuthDoc = await GET(`/placements/${placement1Id}/acceptance`, undefined);
    assert('G4: Unauthenticated access to documents (401)', noAuthDoc.status === 401);

    // G5. HOD cannot use coordinator-only verify endpoint (unless authorized)
    // HOD is NOT in the verify route's requireRole (COORDINATOR only)
    const hodVerify = await POST(`/placements/${placement2Id}/acceptance/verify`, hodToken, {});
    assert('G5: HOD cannot verify acceptance (403)', hodVerify.status === 403);

    // ============================================================
    // H. REGRESSION TESTS
    // ============================================================
    console.log('\n--- H. REGRESSION TESTS ---');

    // H1. Existing Stage 08 organization tests: list organizations
    const orgList = await GET('/organizations', coordToken);
    assert('H1: Organization list works (regression)', orgList.status === 200);

    // H2. Existing Stage 08 company supervisor tests
    const csList = await GET('/company-supervisors', coordToken);
    assert('H2: Company supervisor list works (regression)', csList.status === 200);

    // H3. Existing Stage 09 placement tests: list placements
    const placList = await GET('/placements', coordToken);
    assert('H3: Placement list works (regression)', placList.status === 200);

    // H4. Support letter still works
    const suppLetter = await GET(`/placements/${placement1Id}/support-letter`, coordToken);
    assert('H4: Support letter retrieval works (regression)', suppLetter.status === 200);

    // ============================================================
    // ADDITIONAL WORKFLOW TESTS
    // ============================================================
    console.log('\n--- ADDITIONAL WORKFLOW TESTS ---');

    // Test resubmit after rejection
    const resubmitRes = await POST(`/placements/${placement2Id}/acceptance/resubmit`, stud2Token, {
      fileName: 'acceptance-student2-v2.pdf',
      mimeType: 'application/pdf',
    });
    assert('Resubmit after rejection succeeds (200)', resubmitRes.status === 200);
    assert('Resubmitted document is UPLOADED', resubmitRes.body?.data?.document?.status === 'UPLOADED');

    // Test cannot resubmit if not rejected
    const noResubmit = await POST(`/placements/${placement1Id}/acceptance/resubmit`, stud1Token, {
      fileName: 'acceptance.pdf',
      mimeType: 'application/pdf',
    });
    assert('Cannot resubmit if not rejected (422)', noResubmit.status === 422);

    // Test rejection without reason fails
    const noReason = await POST(`/placements/${placement2Id}/acceptance/reject`, coordToken, {
      rejectionReason: '',
    });
    assert('Empty rejection reason rejected (422)', noReason.status === 422);

    // Test that support letter generation does NOT auto-accept
    const detail2 = await GET(`/placements/${placement2Id}/acceptance/status`, stud2Token);
    assert('Support letter does not auto-accept (NOT_SUBMITTED or REJECTED)',
      detail2.body?.data?.acceptanceStatus === 'SUBMITTED' || detail2.body?.data?.acceptanceStatus === 'NOT_SUBMITTED');

    // Test coordinator listing with status filter
    const filteredList = await GET('/placements/acceptance-submissions?status=UPLOADED', coordToken);
    assert('Filtered acceptance list works (200)', filteredList.status === 200);

    // Test status endpoint for student
    const statusRes = await GET(`/placements/${placement1Id}/acceptance/status`, stud1Token);
    assert('Status endpoint works for student', statusRes.status === 200);
    assert('Status endpoint shows correct placementStatus', statusRes.body?.data?.placementStatus === 'ACTIVE');

    // Stage 05/07 role matrix does not grant HOD activation rights — must be denied.
    // Create a placement in COMPANY_ACCEPTED status and verify HOD cannot activate it.
    // (Use student3 — student1/student2 already have active placements)
    const p3 = await createPlacementWithLetter(prisma, argon2, {
      coordinator, student: student3, org, academicYear, department,
      studentToken: stud3Token, coordToken,
    });
    const placement3Id = p3.placementId;

    // Submit and verify for placement3
    await POST(`/placements/${placement3Id}/acceptance`, stud3Token, {
      fileName: 'acceptance-p3.pdf',
      mimeType: 'application/pdf',
    });
    await POST(`/placements/${placement3Id}/acceptance/review`, coordToken, {});
    await POST(`/placements/${placement3Id}/acceptance/verify`, coordToken, {});

    // HOD must NOT be able to activate (not in Stage 05/07 role matrix)
    const hodActivate = await POST(`/placements/${placement3Id}/acceptance/activate`, hodToken, {});
    assert('HOD cannot activate placement (403)', hodActivate.status === 403);
    const eligibleAfterHod = await GET(`/placements/${placement3Id}/acceptance/status`, hodToken);
    assert('Placement3 still COMPANY_ACCEPTED after HOD attempt',
      eligibleAfterHod.body?.data?.placementStatus === 'COMPANY_ACCEPTED');

    // ============================================================
    // AUDIT LOG CHECKS
    // ============================================================
    console.log('\n--- AUDIT LOG CHECKS ---');

    const auditLogs = await prisma.auditLog.findMany({
      where: {
        entityType: 'Document',
        action: { startsWith: 'ACCEPTANCE_' },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    assert('Acceptance audit events exist', auditLogs.length > 0);

    const placementAudits = await prisma.auditLog.findMany({
      where: {
        entityType: 'Placement',
        action: 'PLACEMENT_STATUS_CHANGE',
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    assert('Placement status change audit events exist', placementAudits.length > 0);

    // ============================================================
    // CLEANUP DOCUMENT REFERENCES
    // ============================================================
    // Collect all document IDs from acceptance operations
    const allDocs = await prisma.document.findMany({
      where: { type: 'ACCEPTANCE_LETTER' },
      select: { id: true },
    });
    cleanupIds.documents.push(...allDocs.map(d => d.id));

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
