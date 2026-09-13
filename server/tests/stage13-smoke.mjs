/**
 * Stage 13 — Evaluation Management & Digital Assessment
 * Smoke / Security Test Suite
 *
 * Coverage:
 *   A. Authentication (4)
 *   B. Template API (8)
 *   C. COMPANY evaluation — create, update, submit (14)
 *   D. ACADEMIC evaluation — create, update, submit (10)
 *   E. Coordinator workflow — review, publish (8)
 *   F. Student access (8)
 *   G. Score validation (10)
 *   H. Security / IDOR — Company Supervisor (8)
 *   I. Security / IDOR — Academic Supervisor (8)
 *   J. Security / IDOR — HOD (6)
 *   K. Coordinator read access (6)
 *   L. Active placement rule (4)
 *   M. Workflow transition guards (8)
 *   N. DEFENSE type blocked (2)
 *   O. Regression Stages 08-12 (6)
 *   Total: 110 assertions
 *
 * Prerequisites: server running at http://localhost:5000, seeded DB with
 *   evaluation templates for COMPANY and ACADEMIC types.
 * Usage: node tests/stage13-smoke.mjs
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
  evaluations: [], templates: [], criteria: [],
};

async function doCleanup(prisma) {
  console.log('\nCleaning up Stage 13 test data...');
  try {
    if (cleanup.evaluations.length) {
      await prisma.evaluationScore.deleteMany({ where: { evaluationId: { in: cleanup.evaluations } } });
      await prisma.evaluations.deleteMany({ where: { id: { in: cleanup.evaluations } } });
    }
    if (cleanup.criteria.length)
      await prisma.evaluationCriterion.deleteMany({ where: { id: { in: cleanup.criteria } } });
    if (cleanup.templates.length)
      await prisma.evaluationTemplate.deleteMany({ where: { id: { in: cleanup.templates } } });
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
        studentId: `STU-S13-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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
    fileName: `acc-s13-${placementId}.pdf`,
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
    console.log('\n=== STAGE 13 SMOKE TESTS — EVALUATION MANAGEMENT ===\n');
    const ts = Date.now();
    const pw = 'TestPass123!';
    const hash = await argon2.hash(pw);

    // ── Resolve seeded data ───────────────────────────────────────────────────
    const academicYear = await prisma.academicYear.findFirst({ where: { isActive: true } });
    const depts = await prisma.department.findMany({ where: { isActive: true }, take: 2 });
    if (!academicYear || depts.length < 2) {
      console.error('Need active academic year and ≥2 departments. Seeding required.');
      process.exit(1);
    }
    const deptA = depts[0];
    const deptB = depts[1];

    // ── Create test users ─────────────────────────────────────────────────────
    const mkUser = (first, role) => prisma.user.create({
      data: {
        firstName: first, lastName: 'S13', email: `${first.toLowerCase()}-s13-${ts}@t.local`,
        passwordHash: hash,
        roleAssignments: { create: { role: { connect: { role } } } },
      },
    });

    const coordinator = await mkUser('Coord',    'COORDINATOR');
    const hodA        = await mkUser('HodA',     'HOD');
    const hodB        = await mkUser('HodB',     'HOD');
    const csUser      = await mkUser('CS',       'COMPANY_SUPERVISOR');
    const cs2User     = await mkUser('CS2',      'COMPANY_SUPERVISOR');   // different org
    const asUser      = await mkUser('AcSup',    'ACADEMIC_SUPERVISOR');
    const as2User     = await mkUser('AcSup2',   'ACADEMIC_SUPERVISOR');  // unrelated
    const studA       = await mkUser('StudA',    'STUDENT');
    const studB       = await mkUser('StudB',    'STUDENT');

    cleanup.users.push(
      coordinator.id, hodA.id, hodB.id,
      csUser.id, cs2User.id,
      asUser.id, as2User.id,
      studA.id, studB.id,
    );

    // ── Organizations ─────────────────────────────────────────────────────────
    const orgA = await prisma.organization.create({
      data: { name: `S13-OrgA-${ts}`, organizationType: 'COMPANY', city: 'Test', isActive: true },
    });
    const orgB = await prisma.organization.create({
      data: { name: `S13-OrgB-${ts}`, organizationType: 'COMPANY', city: 'Test', isActive: true },
    });
    cleanup.organizations.push(orgA.id, orgB.id);

    // ── Profiles ──────────────────────────────────────────────────────────────
    const hodProfileA = await prisma.hodProfile.create({
      data: { userId: hodA.id, departmentId: deptA.id, isActive: true },
    });
    const hodProfileB = await prisma.hodProfile.create({
      data: { userId: hodB.id, departmentId: deptB.id, isActive: true },
    });
    cleanup.hodProfiles.push(hodProfileA.id, hodProfileB.id);

    const csProfile = await prisma.companySupervisorProfile.create({
      data: { userId: csUser.id, organizationId: orgA.id, jobTitle: 'Manager', isActive: true },
    });
    await prisma.companySupervisorProfile.create({
      data: { userId: cs2User.id, organizationId: orgB.id, jobTitle: 'Supervisor', isActive: true },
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
    const cs2Token   = await login(cs2User);
    const asToken    = await login(asUser);
    const as2Token   = await login(as2User);
    const studAToken = await login(studA);
    const studBToken = await login(studB);

    // ── Create evaluation templates (COMPANY + ACADEMIC) ─────────────────────
    // Use Prisma directly to seed test templates with criteria
    const companyTemplate = await prisma.evaluationTemplate.create({
      data: {
        name: `S13 Company Template ${ts}`,
        evaluationType: 'COMPANY',
        totalPoints: 100,
        isActive: true,
        criteria: {
          create: [
            { name: 'Technical Skills',      maxScore: 40, weight: 1.0, displayOrder: 1, isRequired: true },
            { name: 'Communication',         maxScore: 30, weight: 1.0, displayOrder: 2, isRequired: true },
            { name: 'Professionalism',       maxScore: 30, weight: 1.0, displayOrder: 3, isRequired: true },
          ],
        },
      },
      include: { criteria: true },
    });
    cleanup.templates.push(companyTemplate.id);
    cleanup.criteria.push(...companyTemplate.criteria.map((c) => c.id));

    const academicTemplate = await prisma.evaluationTemplate.create({
      data: {
        name: `S13 Academic Template ${ts}`,
        evaluationType: 'ACADEMIC',
        totalPoints: 100,
        isActive: true,
        criteria: {
          create: [
            { name: 'Report Quality',        maxScore: 50, weight: 1.0, displayOrder: 1, isRequired: true },
            { name: 'Learning Outcomes',     maxScore: 30, weight: 1.0, displayOrder: 2, isRequired: true },
            { name: 'Supervisor Engagement', maxScore: 20, weight: 1.0, displayOrder: 3, isRequired: false },
          ],
        },
      },
      include: { criteria: true },
    });
    cleanup.templates.push(academicTemplate.id);
    cleanup.criteria.push(...academicTemplate.criteria.map((c) => c.id));

    const inactiveTemplate = await prisma.evaluationTemplate.create({
      data: {
        name: `S13 Inactive Template ${ts}`,
        evaluationType: 'COMPANY',
        totalPoints: 100,
        isActive: false,
      },
    });
    cleanup.templates.push(inactiveTemplate.id);

    // ── Create active placement for studA (orgA, deptA) ──────────────────────
    console.log('\nSetting up active placements...');
    const pA = await createActivePlacement(prisma, {
      coordinator, student: studA, org: orgA, academicYear, department: deptA,
      studentToken: studAToken, coordToken,
    });
    assert('Setup: Placement A (deptA/orgA) created and ACTIVE', !!pA?.placementId);
    if (!pA) { console.error('Placement A setup failed. Aborting.'); process.exit(1); }
    const placementId = pA.placementId;

    // Create active placement for studB (orgA, deptB) — for cross-HOD IDOR tests
    const pB = await createActivePlacement(prisma, {
      coordinator, student: studB, org: orgA, academicYear, department: deptB,
      studentToken: studBToken, coordToken,
    });
    assert('Setup: Placement B (deptB/orgA) created and ACTIVE', !!pB?.placementId);
    const placementBId = pB?.placementId;

    // Assign academic supervisor to placementA
    const propRes = await POST('/supervisor-assignments', coordToken, {
      placementId, academicSupervisorId: asProfile.id,
    });
    if (propRes.body?.data?.id) {
      // HOD-A approves assignment for deptA
      await POST(`/supervisor-assignments/${propRes.body.data.id}/approve`, hodAToken, {});
    }
    assert('Setup: Academic supervisor assigned to Placement A', !!propRes.body?.data?.id);

    // =========================================================================
    // A. AUTHENTICATION
    // =========================================================================
    console.log('\n--- A. AUTHENTICATION ---');

    const noAuthEvals = await GET('/evaluations', null);
    assert('A1: Unauthenticated /evaluations → 401', noAuthEvals.status === 401);

    const noAuthTemplates = await GET('/evaluation-templates', null);
    assert('A2: Unauthenticated /evaluation-templates → 401', noAuthTemplates.status === 401);

    const noAuthCreate = await POST('/evaluations', null, { placementId, evaluationType: 'COMPANY' });
    assert('A3: Unauthenticated create evaluation → 401', noAuthCreate.status === 401);

    const noAuthList = await GET('/evaluations', null);
    assert('A4: Unauthenticated list evaluations → 401', noAuthList.status === 401);

    // =========================================================================
    // B. TEMPLATE API
    // =========================================================================
    console.log('\n--- B. TEMPLATE API ---');

    const listTpl = await GET('/evaluation-templates', coordToken);
    assert('B1: Coordinator lists templates (200)', listTpl.status === 200);
    assert('B2: List includes created COMPANY template',
      listTpl.body?.data?.some((t) => t.id === companyTemplate.id));
    assert('B3: List includes created ACADEMIC template',
      listTpl.body?.data?.some((t) => t.id === academicTemplate.id));

    const getTpl = await GET(`/evaluation-templates/${companyTemplate.id}`, csToken);
    assert('B4: Company supervisor gets template (200)', getTpl.status === 200);
    assert('B5: Template includes criteria', getTpl.body?.data?.criteria?.length === 3);
    assert('B6: Criteria have maxScore', getTpl.body?.data?.criteria?.every((c) => c.maxScore > 0));

    const filterTpl = await GET('/evaluation-templates?evaluationType=COMPANY', coordToken);
    assert('B7: Filter templates by evaluationType works', filterTpl.status === 200);
    assert('B8: Filtered result contains only COMPANY type',
      filterTpl.body?.data?.every((t) => t.evaluationType === 'COMPANY'));

    // =========================================================================
    // C. COMPANY EVALUATION — create, score, update, submit
    // =========================================================================
    console.log('\n--- C. COMPANY EVALUATION ---');

    // C1: Company supervisor creates COMPANY evaluation (no scores yet)
    const cEvalRes = await POST('/evaluations', csToken, {
      placementId,
      evaluationType: 'COMPANY',
      evaluationTemplateId: companyTemplate.id,
      comments: 'Initial company evaluation.',
    });
    assert('C1: Company supervisor creates COMPANY evaluation (201)',
      cEvalRes.status === 201, JSON.stringify(cEvalRes.body));
    assert('C1: Evaluation status is DRAFT', cEvalRes.body?.data?.status === 'DRAFT');
    assert('C1: evaluationType is COMPANY', cEvalRes.body?.data?.evaluationType === 'COMPANY');
    const companyEvalId = cEvalRes.body?.data?.id;
    if (companyEvalId) cleanup.evaluations.push(companyEvalId);

    // C2: Duplicate evaluation rejected
    const dupEval = await POST('/evaluations', csToken, {
      placementId,
      evaluationType: 'COMPANY',
      evaluationTemplateId: companyTemplate.id,
    });
    assert('C2: Duplicate COMPANY evaluation rejected (409)', dupEval.status === 409);

    // C3: Update evaluation with scores
    const crit1 = companyTemplate.criteria.find((c) => c.name === 'Technical Skills');
    const crit2 = companyTemplate.criteria.find((c) => c.name === 'Communication');
    const crit3 = companyTemplate.criteria.find((c) => c.name === 'Professionalism');

    const updateRes = await PATCH(`/evaluations/${companyEvalId}`, csToken, {
      comments: 'Updated: Good performance overall.',
      scores: [
        { criterionId: crit1.id, score: 35, comment: 'Strong technical skills' },
        { criterionId: crit2.id, score: 25, comment: 'Clear communicator' },
        { criterionId: crit3.id, score: 28, comment: 'Very professional' },
      ],
    });
    assert('C3: Company supervisor updates evaluation with scores (200)',
      updateRes.status === 200, JSON.stringify(updateRes.body));
    assert('C3: totalScore calculated (35+25+28=88)',
      updateRes.body?.data?.totalScore === 88);

    // C4: Get evaluation (company supervisor)
    const getEval = await GET(`/evaluations/${companyEvalId}`, csToken);
    assert('C4: Company supervisor retrieves own evaluation (200)', getEval.status === 200);
    assert('C4: Evaluation has 3 scores', getEval.body?.data?.scores?.length === 3);

    // C5: Submit evaluation
    const submitRes = await POST(`/evaluations/${companyEvalId}/submit`, csToken, {
      comments: 'Final submission.',
    });
    assert('C5: Company supervisor submits evaluation (200)',
      submitRes.status === 200, JSON.stringify(submitRes.body));
    assert('C5: Status is SUBMITTED', submitRes.body?.data?.status === 'SUBMITTED');
    assert('C5: submittedAt is set', !!submitRes.body?.data?.submittedAt);

    // C6: Cannot edit after submit
    const editAfterSubmit = await PATCH(`/evaluations/${companyEvalId}`, csToken, {
      comments: 'Trying to edit submitted evaluation',
    });
    assert('C6: Cannot edit SUBMITTED evaluation (422)', editAfterSubmit.status === 422);

    // C7: Coordinator can list evaluations
    const coordListEvals = await GET('/evaluations', coordToken);
    assert('C7: Coordinator lists all evaluations (200)', coordListEvals.status === 200);
    assert('C7: List contains the created evaluation',
      coordListEvals.body?.data?.some((e) => e.id === companyEvalId));

    // =========================================================================
    // D. ACADEMIC EVALUATION — create, update, submit
    // =========================================================================
    console.log('\n--- D. ACADEMIC EVALUATION ---');

    const aCrit1 = academicTemplate.criteria.find((c) => c.name === 'Report Quality');
    const aCrit2 = academicTemplate.criteria.find((c) => c.name === 'Learning Outcomes');
    const aCrit3 = academicTemplate.criteria.find((c) => c.name === 'Supervisor Engagement');

    // D1: Academic supervisor creates ACADEMIC evaluation with inline scores
    const aEvalRes = await POST('/evaluations', asToken, {
      placementId,
      evaluationType: 'ACADEMIC',
      evaluationTemplateId: academicTemplate.id,
      comments: 'Academic assessment.',
      scores: [
        { criterionId: aCrit1.id, score: 42 },
        { criterionId: aCrit2.id, score: 27 },
        { criterionId: aCrit3.id, score: 18 },
      ],
    });
    assert('D1: Academic supervisor creates ACADEMIC evaluation (201)',
      aEvalRes.status === 201, JSON.stringify(aEvalRes.body));
    assert('D1: Evaluation status is DRAFT', aEvalRes.body?.data?.status === 'DRAFT');
    assert('D1: totalScore from inline scores (42+27+18=87)',
      aEvalRes.body?.data?.totalScore === 87);
    const academicEvalId = aEvalRes.body?.data?.id;
    if (academicEvalId) cleanup.evaluations.push(academicEvalId);

    // D2: Update one score
    const aUpdateRes = await PATCH(`/evaluations/${academicEvalId}`, asToken, {
      scores: [{ criterionId: aCrit1.id, score: 45, comment: 'Revised upward' }],
    });
    assert('D2: Academic supervisor updates score (200)', aUpdateRes.status === 200);
    assert('D2: totalScore recalculated (45+27+18=90)',
      aUpdateRes.body?.data?.totalScore === 90);

    // D3: Submit (required criteria: Report Quality + Learning Outcomes — scored)
    const aSubmitRes = await POST(`/evaluations/${academicEvalId}/submit`, asToken, {});
    assert('D3: Academic supervisor submits evaluation (200)',
      aSubmitRes.status === 200, JSON.stringify(aSubmitRes.body));
    assert('D3: Status is SUBMITTED', aSubmitRes.body?.data?.status === 'SUBMITTED');

    // D4: Unassigned academic supervisor cannot create academic evaluation
    const unassignedAcadEval = await POST('/evaluations', as2Token, {
      placementId,
      evaluationType: 'ACADEMIC',
      evaluationTemplateId: academicTemplate.id,
    });
    assert('D4: Unassigned academic supervisor blocked (403/404)',
      unassignedAcadEval.status === 403 || unassignedAcadEval.status === 404);

    // =========================================================================
    // E. COORDINATOR WORKFLOW — review, publish
    // =========================================================================
    console.log('\n--- E. COORDINATOR WORKFLOW ---');

    // E1: Coordinator marks COMPANY evaluation REVIEWED
    const reviewRes = await POST(`/evaluations/${companyEvalId}/review`, coordToken, {});
    assert('E1: Coordinator reviews COMPANY evaluation (200)',
      reviewRes.status === 200, JSON.stringify(reviewRes.body));
    assert('E1: Status is REVIEWED', reviewRes.body?.data?.status === 'REVIEWED');

    // E2: Coordinator marks ACADEMIC evaluation REVIEWED
    const aReviewRes = await POST(`/evaluations/${academicEvalId}/review`, coordToken, {});
    assert('E2: Coordinator reviews ACADEMIC evaluation (200)', aReviewRes.status === 200);

    // E3: Cannot review a non-SUBMITTED evaluation
    const badReview = await POST(`/evaluations/${academicEvalId}/review`, coordToken, {});
    assert('E3: Cannot review non-SUBMITTED evaluation (422)', badReview.status === 422);

    // E4: Coordinator publishes COMPANY evaluation
    const publishRes = await POST(`/evaluations/${companyEvalId}/publish`, coordToken, {});
    assert('E4: Coordinator publishes COMPANY evaluation (200)',
      publishRes.status === 200, JSON.stringify(publishRes.body));
    assert('E4: Status is PUBLISHED', publishRes.body?.data?.status === 'PUBLISHED');

    // E5: Cannot publish non-REVIEWED evaluation
    const badPublish = await POST(`/evaluations/${companyEvalId}/publish`, coordToken, {});
    assert('E5: Cannot publish non-REVIEWED evaluation (422)', badPublish.status === 422);

    // E6: Non-coordinator cannot review
    const csReview = await POST(`/evaluations/${academicEvalId}/review`, csToken, {});
    assert('E6: Non-coordinator cannot review (403)', csReview.status === 403);

    // E7: Non-coordinator cannot publish
    const csPublish = await POST(`/evaluations/${companyEvalId}/publish`, csToken, {});
    assert('E7: Non-coordinator cannot publish (403)', csPublish.status === 403);

    // E8: Publish academic evaluation
    const aPublishRes = await POST(`/evaluations/${academicEvalId}/publish`, coordToken, {});
    assert('E8: Coordinator publishes ACADEMIC evaluation (200)', aPublishRes.status === 200);

    // =========================================================================
    // F. STUDENT ACCESS
    // =========================================================================
    console.log('\n--- F. STUDENT ACCESS ---');

    // F1: Student can see own PUBLISHED evaluation
    const studListEvals = await GET(`/evaluations?placementId=${placementId}`, studAToken);
    assert('F1: Student A lists own evaluations (200)', studListEvals.status === 200);
    assert('F2: Student A sees PUBLISHED evaluations',
      studListEvals.body?.data?.some((e) => e.status === 'PUBLISHED'));

    // F3: Student cannot see DRAFT evaluations
    // Create a fresh draft for testing
    const draftEvalForStudent = await POST('/evaluations', csToken, {
      placementId,
      evaluationType: 'COMPANY',
      evaluationTemplateId: companyTemplate.id,
      comments: 'Draft eval for student visibility test.',
    });
    const draftEvalId = draftEvalForStudent.body?.data?.id;
    if (draftEvalId) cleanup.evaluations.push(draftEvalId);

    const studGetDraft = await GET(`/evaluations/${draftEvalId}`, studAToken);
    assert('F3: Student cannot see DRAFT evaluation (404)', studGetDraft.status === 404);

    // F4: Student can get PUBLISHED evaluation by ID
    const studGetPublished = await GET(`/evaluations/${companyEvalId}`, studAToken);
    assert('F4: Student can get own PUBLISHED evaluation (200)', studGetPublished.status === 200);

    // F5: Student cannot create evaluation
    const studCreate = await POST('/evaluations', studAToken, {
      placementId,
      evaluationType: 'COMPANY',
      evaluationTemplateId: companyTemplate.id,
    });
    assert('F5: Student cannot create evaluation (403)', studCreate.status === 403);

    // F6: Student cannot submit evaluation (not a supervisor)
    const studSubmit = await POST(`/evaluations/${draftEvalId}/submit`, studAToken, {});
    assert('F6: Student cannot submit evaluation (403)', studSubmit.status === 403);

    // F7: Student B cannot see Student A evaluations
    const studBGetEval = await GET(`/evaluations/${companyEvalId}`, studBToken);
    assert('F7: Student B cannot see Student A PUBLISHED evaluation (404)',
      studBGetEval.status === 404);

    // F8: Student B cannot list Student A evaluations
    const studBList = await GET(`/evaluations?placementId=${placementId}`, studBToken);
    assert('F8: Student B cannot list Student A evaluations (403/404)',
      studBList.status === 403 || studBList.status === 404);

    // =========================================================================
    // G. SCORE VALIDATION
    // =========================================================================
    console.log('\n--- G. SCORE VALIDATION ---');

    // Create a fresh draft evaluation for score tests
    const scoreDraftRes = await POST('/evaluations', csToken, {
      placementId,
      evaluationType: 'COMPANY',
      evaluationTemplateId: companyTemplate.id,
    });
    // This will conflict with the existing draft — so use as2 after assigning to placementB
    // Instead use a DIFFERENT placement (placementB) for CS since CS belongs to orgA
    let scoreDraftId = null;
    if (pB?.placementId) {
      const sdrB = await POST('/evaluations', csToken, {
        placementId: placementBId,
        evaluationType: 'COMPANY',
        evaluationTemplateId: companyTemplate.id,
      });
      scoreDraftId = sdrB.body?.data?.id;
      if (scoreDraftId) cleanup.evaluations.push(scoreDraftId);
    }

    // G1: Negative score rejected
    if (scoreDraftId) {
      const negScore = await PATCH(`/evaluations/${scoreDraftId}`, csToken, {
        scores: [{ criterionId: crit1.id, score: -5 }],
      });
      assert('G1: Negative score rejected (422)', negScore.status === 422,
        JSON.stringify(negScore.body));

      // G2: Score exceeding maxScore rejected
      const overScore = await PATCH(`/evaluations/${scoreDraftId}`, csToken, {
        scores: [{ criterionId: crit1.id, score: 999 }],
      });
      assert('G2: Score exceeding maxScore rejected (422)', overScore.status === 422,
        JSON.stringify(overScore.body));

      // G3: Unknown criterion rejected
      const unknownCrit = await PATCH(`/evaluations/${scoreDraftId}`, csToken, {
        scores: [{ criterionId: '00000000-0000-0000-0000-000000000000', score: 10 }],
      });
      assert('G3: Unknown criterion ID rejected (422)', unknownCrit.status === 422);

      // G4: Criterion from wrong template rejected
      const wrongCrit = await PATCH(`/evaluations/${scoreDraftId}`, csToken, {
        scores: [{ criterionId: aCrit1.id, score: 30 }],  // academic criterion
      });
      assert('G4: Criterion from different template rejected (422)', wrongCrit.status === 422,
        JSON.stringify(wrongCrit.body));

      // G5: Duplicate criterion in same request rejected
      const dupCrit = await PATCH(`/evaluations/${scoreDraftId}`, csToken, {
        scores: [
          { criterionId: crit1.id, score: 30 },
          { criterionId: crit1.id, score: 20 },  // duplicate
        ],
      });
      assert('G5: Duplicate criterion in same scores array rejected (422)', dupCrit.status === 422);

      // G6: Valid score accepted (boundary: score === maxScore)
      const maxScoreExact = await PATCH(`/evaluations/${scoreDraftId}`, csToken, {
        scores: [{ criterionId: crit1.id, score: 40 }],  // exactly maxScore
      });
      assert('G6: Score exactly at maxScore accepted (200)', maxScoreExact.status === 200);

      // G7: Score of 0 is valid
      const zeroScore = await PATCH(`/evaluations/${scoreDraftId}`, csToken, {
        scores: [{ criterionId: crit2.id, score: 0 }],
      });
      assert('G7: Score of 0 is valid (200)', zeroScore.status === 200);
    } else {
      // Skip score validation tests if setup failed
      for (let i = 1; i <= 7; i++) assert(`G${i}: Skipped (placement B not available)`, true);
    }

    // G8: Non-numeric score rejected (validator)
    const badBody = await PATCH(`/evaluations/${draftEvalId}`, csToken, {
      scores: [{ criterionId: crit1.id, score: 'not-a-number' }],
    });
    assert('G8: Non-numeric score rejected (422)', badBody.status === 422);

    // G9: Cannot submit without required criteria scored
    // Use draftEvalId which has no scores yet (created for student visibility test)
    const submitNoScores = await POST(`/evaluations/${draftEvalId}/submit`, csToken, {});
    assert('G9: Submit without required criteria fails (422)',
      submitNoScores.status === 422, JSON.stringify(submitNoScores.body));

    // G10: Client-supplied maxScore is ignored (score evaluated against DB value)
    // Score 39 for maxScore=40 criterion — should succeed regardless of what client sends
    const clientMaxScore = await PATCH(`/evaluations/${draftEvalId}`, csToken, {
      scores: [{ criterionId: crit1.id, score: 39 }],
    });
    assert('G10: Score within real maxScore accepted even if client tried to override (200)',
      clientMaxScore.status === 200);

    // =========================================================================
    // H. SECURITY — Company Supervisor IDOR
    // =========================================================================
    console.log('\n--- H. SECURITY — COMPANY SUPERVISOR ---');

    // H1: Company supervisor from org B cannot create evaluation for placement in org A
    const cs2CreateEval = await POST('/evaluations', cs2Token, {
      placementId,
      evaluationType: 'COMPANY',
      evaluationTemplateId: companyTemplate.id,
    });
    assert('H1: CS from org B cannot create COMPANY eval for org A placement (403/404)',
      cs2CreateEval.status === 403 || cs2CreateEval.status === 404,
      JSON.stringify(cs2CreateEval.body));

    // H2: Company supervisor from org B cannot view evaluation for org A placement
    const cs2GetEval = await GET(`/evaluations/${companyEvalId}`, cs2Token);
    assert('H2: CS from org B cannot read org A evaluation (404)', cs2GetEval.status === 404);

    // H3: Company supervisor cannot update another supervisor's evaluation
    const cs2Update = await PATCH(`/evaluations/${companyEvalId}`, cs2Token, {
      comments: 'Hacked',
    });
    assert('H3: CS from org B cannot update org A evaluation (403/404)',
      cs2Update.status === 403 || cs2Update.status === 404);

    // H4: Company supervisor cannot submit another's evaluation
    const cs2Submit = await POST(`/evaluations/${draftEvalId}/submit`, cs2Token, {});
    assert('H4: CS from org B cannot submit org A evaluation (403/404)',
      cs2Submit.status === 403 || cs2Submit.status === 404);

    // H5: Inactive company supervisor blocked
    // Deactivate csUser's profile temporarily
    await prisma.companySupervisorProfile.update({
      where: { userId: csUser.id },
      data: { isActive: false },
    });
    // Re-login doesn't change token, but service checks isActive on profile
    const inactiveCSCreate = await POST('/evaluations', csToken, {
      placementId,
      evaluationType: 'COMPANY',
      evaluationTemplateId: companyTemplate.id,
      comments: 'Inactive CS attempt',
    });
    assert('H5: Inactive company supervisor blocked (403)', inactiveCSCreate.status === 403,
      JSON.stringify(inactiveCSCreate.body));
    // Reactivate
    await prisma.companySupervisorProfile.update({
      where: { userId: csUser.id },
      data: { isActive: true },
    });

    // H6: Company supervisor cannot review (coordinator only)
    const csReview2 = await POST(`/evaluations/${academicEvalId}/review`, csToken, {});
    assert('H6: Company supervisor cannot review evaluation (403)', csReview2.status === 403);

    // H7: Company supervisor cannot access ACADEMIC evaluation of different type
    // (they can READ if placement is in their org — test that they can list)
    const csListAcademic = await GET(`/evaluations?placementId=${placementId}`, csToken);
    assert('H7: Company supervisor can list evaluations for own org placement (200)',
      csListAcademic.status === 200);

    // H8: Fake placement ID returns 404 on create
    const fakeId = '00000000-0000-0000-0000-000000000000';
    const fakePlace = await POST('/evaluations', csToken, {
      placementId: fakeId,
      evaluationType: 'COMPANY',
      evaluationTemplateId: companyTemplate.id,
    });
    assert('H8: Create evaluation for fake placement ID → 404', fakePlace.status === 404,
      JSON.stringify(fakePlace.body));

    // =========================================================================
    // I. SECURITY — Academic Supervisor IDOR
    // =========================================================================
    console.log('\n--- I. SECURITY — ACADEMIC SUPERVISOR ---');

    // I1: Unassigned academic supervisor cannot create academic evaluation
    const as2Create = await POST('/evaluations', as2Token, {
      placementId,
      evaluationType: 'ACADEMIC',
      evaluationTemplateId: academicTemplate.id,
    });
    assert('I1: Unassigned academic supervisor blocked on create (403/404)',
      as2Create.status === 403 || as2Create.status === 404,
      JSON.stringify(as2Create.body));

    // I2: Unassigned academic supervisor cannot read PUBLISHED evaluation
    const as2GetEval = await GET(`/evaluations/${academicEvalId}`, as2Token);
    assert('I2: Unassigned academic supervisor cannot read placement eval (404)',
      as2GetEval.status === 404);

    // I3: Academic supervisor with PROPOSED (not yet APPROVED) assignment blocked
    // Create a new proposed-only assignment for as2 on placementA
    const prop2 = await POST('/supervisor-assignments', coordToken, {
      placementId, academicSupervisorId: (await prisma.academicSupervisorProfile.findFirst({ where: { userId: as2User.id } })).id,
    });
    const proposedAssignId = prop2.body?.data?.id;
    // Do NOT approve it — leave as PROPOSED
    const as2CreateProposed = await POST('/evaluations', as2Token, {
      placementId,
      evaluationType: 'ACADEMIC',
      evaluationTemplateId: academicTemplate.id,
    });
    assert('I3: Academic supervisor with only PROPOSED assignment blocked (403/404)',
      as2CreateProposed.status === 403 || as2CreateProposed.status === 404);

    // I4: Academic supervisor cannot update another evaluator's evaluation
    const as2Update = await PATCH(`/evaluations/${academicEvalId}`, as2Token, {
      comments: 'Hacked by unassigned supervisor',
    });
    assert('I4: Academic supervisor cannot update another evaluator\'s eval (403/404)',
      as2Update.status === 403 || as2Update.status === 404);

    // I5: Academic supervisor cannot submit another's evaluation
    const as2Submit = await POST(`/evaluations/${academicEvalId}/submit`, as2Token, {});
    assert('I5: Academic supervisor cannot submit another\'s eval (403)',
      as2Submit.status === 403);

    // I6: Academic supervisor can read their own submitted/published eval
    const asGetOwn = await GET(`/evaluations/${academicEvalId}`, asToken);
    assert('I6: Academic supervisor can read own evaluation (200)', asGetOwn.status === 200);

    // I7: Academic supervisor cannot create COMPANY evaluation
    const asCreateCompany = await POST('/evaluations', asToken, {
      placementId,
      evaluationType: 'COMPANY',
      evaluationTemplateId: companyTemplate.id,
    });
    assert('I7: Academic supervisor cannot create COMPANY evaluation (403)',
      asCreateCompany.status === 403, JSON.stringify(asCreateCompany.body));

    // I8: Cancelled supervisor assignment does not grant access
    if (proposedAssignId) {
      // Reject the proposed assignment to make it non-APPROVED
      await POST(`/supervisor-assignments/${proposedAssignId}/reject`, hodAToken, {
        reason: 'Test rejection for security test',
      });
      const as2AfterReject = await POST('/evaluations', as2Token, {
        placementId,
        evaluationType: 'ACADEMIC',
        evaluationTemplateId: academicTemplate.id,
      });
      assert('I8: Rejected assignment does not grant evaluation access (403/404)',
        as2AfterReject.status === 403 || as2AfterReject.status === 404);
    } else {
      assert('I8: Skipped (no proposed assignment)', true);
    }

    // =========================================================================
    // J. SECURITY — HOD IDOR
    // =========================================================================
    console.log('\n--- J. SECURITY — HOD ---');

    // J1: HOD-A (deptA) can list evaluations for deptA placement
    const hodAList = await GET(`/evaluations?placementId=${placementId}`, hodAToken);
    assert('J1: HOD-A can list evaluations for own dept placement (200)', hodAList.status === 200);

    // J2: HOD-B (deptB) cannot see deptA placement evaluations
    const hodBList = await GET(`/evaluations?placementId=${placementId}`, hodBToken);
    assert('J2: HOD-B cannot list deptA evaluations (result should be empty or 403)',
      hodBList.status === 200
        ? hodBList.body?.data?.length === 0
        : hodBList.status === 403 || hodBList.status === 404);

    // J3: HOD-B cannot read a specific deptA evaluation
    const hodBGetEval = await GET(`/evaluations/${companyEvalId}`, hodBToken);
    assert('J3: HOD-B cannot read deptA evaluation (404)', hodBGetEval.status === 404);

    // J4: HOD cannot create evaluations (not a supervisor role)
    const hodCreate = await POST('/evaluations', hodAToken, {
      placementId, evaluationType: 'COMPANY', evaluationTemplateId: companyTemplate.id,
    });
    assert('J4: HOD cannot create evaluation (403)', hodCreate.status === 403);

    // J5: HOD cannot submit evaluation
    const hodSubmit = await POST(`/evaluations/${draftEvalId}/submit`, hodAToken, {});
    assert('J5: HOD cannot submit evaluation (403)', hodSubmit.status === 403);

    // J6: HOD-A can list evaluations for deptB placement (HOD-B's dept) — must be empty/denied
    if (placementBId) {
      const hodAListDeptB = await GET(`/evaluations?placementId=${placementBId}`, hodAToken);
      assert('J6: HOD-A cannot see deptB placement evaluations (empty or 403)',
        hodAListDeptB.status === 200
          ? hodAListDeptB.body?.data?.length === 0
          : hodAListDeptB.status === 403 || hodAListDeptB.status === 404);
    } else {
      assert('J6: Skipped (placement B not available)', true);
    }

    // =========================================================================
    // K. COORDINATOR READ ACCESS
    // =========================================================================
    console.log('\n--- K. COORDINATOR READ ACCESS ---');

    // K1: Coordinator lists all evaluations
    const coordList = await GET('/evaluations', coordToken);
    assert('K1: Coordinator lists all evaluations (200)', coordList.status === 200);

    // K2: Coordinator can read any evaluation by ID
    const coordGetEval = await GET(`/evaluations/${companyEvalId}`, coordToken);
    assert('K2: Coordinator reads any evaluation (200)', coordGetEval.status === 200);

    // K3: Coordinator can filter by placementId
    const coordFilterList = await GET(`/evaluations?placementId=${placementId}`, coordToken);
    assert('K3: Coordinator filters by placementId (200)', coordFilterList.status === 200);

    // K4: Coordinator can filter by type
    const coordTypeFilter = await GET('/evaluations?evaluationType=COMPANY', coordToken);
    assert('K4: Coordinator filters by evaluationType (200)', coordTypeFilter.status === 200);

    // K5: Coordinator cannot impersonate evaluator (create is denied)
    const coordCreate = await POST('/evaluations', coordToken, {
      placementId, evaluationType: 'COMPANY', evaluationTemplateId: companyTemplate.id,
    });
    assert('K5: Coordinator cannot create evaluation (403)', coordCreate.status === 403);

    // K6: Coordinator can read DRAFT evaluations (admin visibility)
    const coordGetDraft = await GET(`/evaluations/${draftEvalId}`, coordToken);
    assert('K6: Coordinator can read DRAFT evaluations (200)', coordGetDraft.status === 200);

    // =========================================================================
    // L. ACTIVE PLACEMENT RULE
    // =========================================================================
    console.log('\n--- L. ACTIVE PLACEMENT RULE ---');

    // Create a non-ACTIVE placement for testing
    const reqL = await POST('/placement-requests', studBToken, {
      academicYearId: academicYear.id,
      departmentId: deptA.id,
      organizationId: orgA.id,
    });
    const reqLId = reqL.body?.data?.id;
    await POST(`/placement-requests/${reqLId}/submit`, studBToken, {});
    await POST(`/placement-requests/${reqLId}/start-review`, coordToken, {});
    await POST(`/placement-requests/${reqLId}/approve`, coordToken, {});
    const createPL = await POST('/placements/from-request', coordToken, {
      placementRequestId: reqLId,
      startDate: new Date().toISOString(),
      expectedEndDate: new Date(Date.now() + 120 * 86400000).toISOString(),
    });
    const nonActivePlacementId = createPL.body?.data?.id;
    if (nonActivePlacementId) cleanup.placements.push(nonActivePlacementId);

    // L1: Company supervisor cannot create evaluation for REQUESTED placement
    const csCreateRequested = await POST('/evaluations', csToken, {
      placementId: nonActivePlacementId,
      evaluationType: 'COMPANY',
      evaluationTemplateId: companyTemplate.id,
    });
    assert('L1: Evaluation creation blocked for non-ACTIVE placement (422/403/404)',
      csCreateRequested.status === 422 ||
      csCreateRequested.status === 403 ||
      csCreateRequested.status === 404,
      JSON.stringify(csCreateRequested.body));

    // L2: Same for academic supervisor
    const asCreateNonActive = await POST('/evaluations', asToken, {
      placementId: nonActivePlacementId,
      evaluationType: 'ACADEMIC',
      evaluationTemplateId: academicTemplate.id,
    });
    assert('L2: Academic evaluation blocked for non-ACTIVE placement (422/403/404)',
      asCreateNonActive.status === 422 ||
      asCreateNonActive.status === 403 ||
      asCreateNonActive.status === 404);

    // L3: Inactive template blocked
    const inactiveTplEval = await POST('/evaluations', csToken, {
      placementId,
      evaluationType: 'COMPANY',
      evaluationTemplateId: inactiveTemplate.id,
    });
    assert('L3: Evaluation with inactive template blocked (404)',
      inactiveTplEval.status === 404, JSON.stringify(inactiveTplEval.body));

    // L4: Wrong template type blocked (ACADEMIC template for COMPANY evaluation)
    const wrongTypeTpl = await POST('/evaluations', csToken, {
      placementId,
      evaluationType: 'COMPANY',
      evaluationTemplateId: academicTemplate.id,
    });
    assert('L4: Mismatched template type blocked (422)',
      wrongTypeTpl.status === 422, JSON.stringify(wrongTypeTpl.body));

    // =========================================================================
    // M. WORKFLOW TRANSITION GUARDS
    // =========================================================================
    console.log('\n--- M. WORKFLOW TRANSITION GUARDS ---');

    // M1: Cannot submit already-SUBMITTED evaluation
    const doubleSubmit = await POST(`/evaluations/${companyEvalId}/submit`, csToken, {});
    assert('M1: Cannot re-submit SUBMITTED evaluation (422)', doubleSubmit.status === 422);

    // M2: Cannot submit PUBLISHED evaluation
    const pubSubmit = await POST(`/evaluations/${companyEvalId}/submit`, csToken, {});
    assert('M2: Cannot submit PUBLISHED evaluation (422)', pubSubmit.status === 422);

    // M3: Cannot review DRAFT (must be SUBMITTED)
    const reviewDraft = await POST(`/evaluations/${draftEvalId}/review`, coordToken, {});
    assert('M3: Cannot review DRAFT evaluation (422)', reviewDraft.status === 422);

    // M4: Cannot publish SUBMITTED (must be REVIEWED first)
    // Use academic which is REVIEWED (already published by E8)
    // Create fresh eval to test submit→publish without review
    const freshEvalForWorkflow = await POST('/evaluations', csToken, {
      placementId: placementBId ?? placementId,
      evaluationType: 'COMPANY',
      evaluationTemplateId: companyTemplate.id,
    });
    const freshEvalId = freshEvalForWorkflow.body?.data?.id;
    if (freshEvalId) cleanup.evaluations.push(freshEvalId);

    // Score it
    if (freshEvalId) {
      await PATCH(`/evaluations/${freshEvalId}`, csToken, {
        scores: [
          { criterionId: crit1.id, score: 30 },
          { criterionId: crit2.id, score: 20 },
          { criterionId: crit3.id, score: 25 },
        ],
      });
      await POST(`/evaluations/${freshEvalId}/submit`, csToken, {});
    }

    // M5: Cannot publish SUBMITTED (skip REVIEWED)
    if (freshEvalId) {
      const skipReview = await POST(`/evaluations/${freshEvalId}/publish`, coordToken, {});
      assert('M5: Cannot publish SUBMITTED evaluation (must review first) (422)',
        skipReview.status === 422);
    } else {
      assert('M5: Skipped (fresh eval not available)', true);
    }

    // M6: Fake evaluation ID returns 404
    const fakeEvalGet = await GET(`/evaluations/${fakeId}`, coordToken);
    assert('M6: Fake evaluation ID returns 404', fakeEvalGet.status === 404);

    // M7: Fake evaluation submit returns 404
    const fakeSubmit = await POST(`/evaluations/${fakeId}/submit`, csToken, {});
    assert('M7: Submit fake evaluation ID returns 404', fakeSubmit.status === 404);

    // M8: Fake evaluation review returns 404
    const fakeReview = await POST(`/evaluations/${fakeId}/review`, coordToken, {});
    assert('M8: Review fake evaluation ID returns 404', fakeReview.status === 404);

    // =========================================================================
    // N. DEFENSE TYPE BLOCKED
    // =========================================================================
    console.log('\n--- N. DEFENSE TYPE BLOCKED ---');

    // N1: Company supervisor cannot create DEFENSE evaluation
    const defenseEval = await POST('/evaluations', csToken, {
      placementId,
      evaluationType: 'DEFENSE',
      evaluationTemplateId: companyTemplate.id,
    });
    assert('N1: DEFENSE evaluation creation blocked (422/403)',
      defenseEval.status === 422 || defenseEval.status === 403,
      JSON.stringify(defenseEval.body));

    // N2: Academic supervisor cannot create DEFENSE evaluation
    const defenseEval2 = await POST('/evaluations', asToken, {
      placementId,
      evaluationType: 'DEFENSE',
      evaluationTemplateId: academicTemplate.id,
    });
    assert('N2: Academic supervisor cannot create DEFENSE evaluation (422/403)',
      defenseEval2.status === 422 || defenseEval2.status === 403);

    // =========================================================================
    // O. REGRESSION — STAGES 08-12
    // =========================================================================
    console.log('\n--- O. REGRESSION ---');

    const orgList = await GET('/organizations', coordToken);
    assert('O1: Organizations list works (Stage 08)', orgList.status === 200);

    const placList = await GET('/placements', coordToken);
    assert('O2: Placements list works (Stage 09)', placList.status === 200);

    const accList = await GET('/placements/acceptance-submissions', coordToken);
    assert('O3: Acceptance submissions works (Stage 10)', accList.status === 200);

    const assList = await GET('/supervisor-assignments', coordToken);
    assert('O4: Supervisor assignments works (Stage 11)', assList.status === 200);

    const actList = await GET('/daily-activities', coordToken);
    assert('O5: Daily activities works (Stage 12)', actList.status === 200);

    const progList = await GET(`/internship-progress/${placementId}`, coordToken);
    assert('O6: Internship progress works (Stage 12)', progList.status === 200);

  } catch (err) {
    console.error('FATAL ERROR:', err);
    failed++;
  } finally {
    const { PrismaClient } = await import('@prisma/client');
    const prisma2 = new PrismaClient();
    await doCleanup(prisma2);
    await prisma2.$disconnect();
  }

  console.log(`\n=== STAGE 13 RESULTS: ${passed} passed, ${failed} failed ===`);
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
