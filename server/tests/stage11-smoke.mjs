import http from 'node:http';
import fs from 'node:fs';

const BASE = 'http://localhost:5000/api/v1';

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

/**
 * Multipart upload with a real (minimal) PDF body. Acceptance upload stores the
 * file through multer and validates the MIME allowlist plus `%PDF` magic bytes,
 * so a metadata-only JSON body is rejected with 400.
 */
function POST_FILE(p, token, { fileName = 'acceptance.pdf' } = {}) {
  return new Promise((resolve, reject) => {
    const boundary = `----s11Smoke${Date.now()}`;
    const head = Buffer.from(
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="file"; filename="${fileName}"\r\n` +
      'Content-Type: application/pdf\r\n\r\n',
      'utf8'
    );
    const body = Buffer.concat([
      head,
      Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'utf8'),
      Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8'),
    ]);

    const url = new URL(`${BASE}${p}`);
    const req = http.request(
      url,
      {
        method: 'POST',
        agent: false,
        headers: {
          'Content-Type': `multipart/form-data; boundary=${boundary}`,
          'Content-Length': body.length,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
      (res) => {
        let data = '';
        res.on('data', (c) => (data += c));
        res.on('end', () => {
          try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
          catch { resolve({ status: res.statusCode, body: data }); }
        });
        res.on('error', (e) => resolve({ status: 0, body: `RESET: ${e.message}` }));
      }
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

let passed = 0;
let failed = 0;
const failures = [];
const cleanupIds = { users: [], organizations: [], placements: [], hodProfiles: [], files: [] };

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
    if (cleanupIds.placements.length) {
      await prisma.placementStatusHistory.deleteMany({ where: { placementId: { in: cleanupIds.placements } } });
      await prisma.supervisorAssignment.deleteMany({ where: { placementId: { in: cleanupIds.placements } } });
      // Collect remaining files before the rows disappear so nothing is orphaned.
      const docs = await prisma.document.findMany({
        where: { placementId: { in: cleanupIds.placements } },
        select: { filePath: true },
      });
      for (const d of docs) if (d.filePath) cleanupIds.files.push(d.filePath);
      await prisma.placement.deleteMany({ where: { id: { in: cleanupIds.placements } } });
    }
    await prisma.placementRequest.deleteMany({ where: { student: { userId: { in: cleanupIds.users } } } });
    await prisma.academicSupervisorProfile.deleteMany({ where: { userId: { in: cleanupIds.users } } });
    await prisma.companySupervisorProfile.deleteMany({ where: { userId: { in: cleanupIds.users } } });
    if (cleanupIds.hodProfiles.length) {
      await prisma.hodProfile.deleteMany({ where: { id: { in: cleanupIds.hodProfiles } } });
    }
    if (cleanupIds.organizations.length) {
      await prisma.organization.deleteMany({ where: { id: { in: cleanupIds.organizations } } });
    }
    await prisma.studentProfile.deleteMany({ where: { userId: { in: cleanupIds.users } } });
    await prisma.userRoleAssignment.deleteMany({ where: { userId: { in: cleanupIds.users } } });
    await prisma.user.deleteMany({ where: { id: { in: cleanupIds.users } } });
    let removedFiles = 0;
    for (const filePath of new Set(cleanupIds.files)) {
      try {
        if (fs.existsSync(filePath)) { fs.unlinkSync(filePath); removedFiles++; }
      } catch { /* best effort */ }
    }
    if (removedFiles) console.log(`Removed ${removedFiles} test file(s) from storage.`);
    console.log('Cleanup done.');
  } catch (e) {
    console.log('Cleanup warning:', e.message);
  }
}

async function createPlacementAtLetterStage(prisma, { coordinator, student, org, academicYear, department, studentToken, coordToken }) {
  let profile = await prisma.studentProfile.findFirst({ where: { userId: student.id } });
  if (!profile) {
    profile = await prisma.studentProfile.create({
      data: {
        userId: student.id,
        studentId: `STU-S11-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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
  if (letter) {
    // Track the generated PDF so cleanup removes it from disk too.
    if (letter.pdfFilePath) cleanupIds.files.push(letter.pdfFilePath);
    await prisma.supportLetter.delete({ where: { id: letter.id } });
  }

  return placementId;
}

async function activatePlacement(placementId, { studentToken, coordToken, prisma }) {
  const up = await POST_FILE(`/placements/${placementId}/acceptance`, studentToken, {
    fileName: `acceptance-${placementId}.pdf`,
  });
  if (up.status !== 201) {
    console.log(`  (activate ${String(placementId).slice(0, 8)}: upload failed ${up.status} ${JSON.stringify(up.body)})`);
    return false;
  }
  // Track the uploaded file so cleanup removes it from disk as well.
  const doc = await prisma.document.findFirst({
    where: { placementId, type: 'ACCEPTANCE_LETTER' },
    select: { filePath: true },
  });
  if (doc?.filePath) cleanupIds.files.push(doc.filePath);
  await POST(`/placements/${placementId}/acceptance/review`, coordToken, {});
  await POST(`/placements/${placementId}/acceptance/verify`, coordToken, {});
  const act = await POST(`/placements/${placementId}/acceptance/activate`, coordToken, {});
  if (act.body?.data?.status !== 'ACTIVE') {
    console.log(`  (activate ${String(placementId).slice(0, 8)}: ${act.status} ${JSON.stringify(act.body)})`);
  }
  return act.body?.data?.status === 'ACTIVE';
}

async function main() {
  const { PrismaClient } = await import('@prisma/client');
  const argon2 = (await import('argon2')).default;
  const prisma = new PrismaClient();

  try {
    console.log('\n=== STAGE 11 SMOKE TESTS ===\n');
    console.log('Setting up test data...');
    const ts = Date.now();

    const coordinator = await prisma.user.create({
      data: { firstName: 'C', lastName: 'S11', email: `c-s11-${ts}@t.local`,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: { create: { role: { connect: { role: 'COORDINATOR' } } } } },
    });
    const hod = await prisma.user.create({
      data: { firstName: 'H', lastName: 'S11', email: `h-s11-${ts}@t.local`,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: { create: { role: { connect: { role: 'HOD' } } } } },
    });
    const sup1 = await prisma.user.create({
      data: { firstName: 'S1', lastName: 'Sup', email: `s1-s11-${ts}@t.local`,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: { create: { role: { connect: { role: 'ACADEMIC_SUPERVISOR' } } } } },
    });
    const sup2 = await prisma.user.create({
      data: { firstName: 'S2', lastName: 'Sup', email: `s2-s11-${ts}@t.local`,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: { create: { role: { connect: { role: 'ACADEMIC_SUPERVISOR' } } } } },
    });
    const sup3 = await prisma.user.create({
      data: { firstName: 'S3', lastName: 'Sup', email: `s3-s11-${ts}@t.local`,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: { create: { role: { connect: { role: 'ACADEMIC_SUPERVISOR' } } } } },
    });
    const supInactive = await prisma.user.create({
      data: { firstName: 'SI', lastName: 'Sup', email: `si-s11-${ts}@t.local`, isActive: false,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: { create: { role: { connect: { role: 'ACADEMIC_SUPERVISOR' } } } } },
    });
    const stud1 = await prisma.user.create({
      data: { firstName: 'ST', lastName: 'One', email: `st1-s11-${ts}@t.local`,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: { create: { role: { connect: { role: 'STUDENT' } } } } },
    });
    const stud2 = await prisma.user.create({
      data: { firstName: 'ST', lastName: 'Two', email: `st2-s11-${ts}@t.local`,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: { create: { role: { connect: { role: 'STUDENT' } } } } },
    });
    const stud3 = await prisma.user.create({
      data: { firstName: 'ST', lastName: 'Three', email: `st3-s11-${ts}@t.local`,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: { create: { role: { connect: { role: 'STUDENT' } } } } },
    });
    const stud4 = await prisma.user.create({
      data: { firstName: 'ST', lastName: 'Four', email: `st4-s11-${ts}@t.local`,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: { create: { role: { connect: { role: 'STUDENT' } } } } },
    });
    const stud5 = await prisma.user.create({
      data: { firstName: 'ST', lastName: 'Five', email: `st5-s11-${ts}@t.local`,
        passwordHash: await argon2.hash('TestPass123!'),
        roleAssignments: { create: { role: { connect: { role: 'STUDENT' } } } } },
    });
    cleanupIds.users.push(coordinator.id, hod.id, sup1.id, sup2.id, sup3.id, supInactive.id, stud1.id, stud2.id, stud3.id, stud4.id, stud5.id);

    const academicYear = await prisma.academicYear.findFirst({ where: { isActive: true } });
    const department = await prisma.department.findFirst({ where: { isActive: true } });
    if (!academicYear || !department) {
      console.error('No active academic year or department. Seeding required.');
      process.exit(1);
    }

    const pStud1 = await prisma.studentProfile.create({
      data: { userId: stud1.id, studentId: `STU-S11-01-${ts}`, departmentId: department.id,
        programName: 'Computer Engineering', academicLevel: 'YEAR_4' },
    });
    const pStud2 = await prisma.studentProfile.create({
      data: { userId: stud2.id, studentId: `STU-S11-02-${ts}`, departmentId: department.id,
        programName: 'Computer Engineering', academicLevel: 'YEAR_4' },
    });

    const [aS1, aS2, aS3, aSI] = await Promise.all([
      prisma.academicSupervisorProfile.create({ data: { userId: sup1.id, departmentId: department.id, isActive: true } }),
      prisma.academicSupervisorProfile.create({ data: { userId: sup2.id, departmentId: department.id, isActive: true } }),
      prisma.academicSupervisorProfile.create({ data: { userId: sup3.id, departmentId: department.id, isActive: true } }),
      prisma.academicSupervisorProfile.create({ data: { userId: supInactive.id, departmentId: department.id, isActive: true } }),
    ]);

    // Stage 11 FIX: create a HodProfile so the HOD is authorised for this department.
    const hodProfile = await prisma.hodProfile.create({
      data: { userId: hod.id, departmentId: department.id, isActive: true },
    });
    cleanupIds.hodProfiles.push(hodProfile.id);

    const org = await prisma.organization.create({
      data: { name: `TestOrg-S11-${ts}`, organizationType: 'COMPANY', city: 'Istanbul', isActive: true },
    });
    const org2 = await prisma.organization.create({
      data: { name: `TestOrg2-S11-${ts}`, organizationType: 'COMPANY', city: 'Istanbul', isActive: true },
    });
    cleanupIds.organizations.push(org.id, org2.id);

    const login = async (u) => (await POST('/auth/login', null, { email: u.email, password: 'TestPass123!' })).body?.data?.accessToken;
    const coordToken = await login(coordinator);
    const hodToken = await login(hod);
    const sup1Token = await login(sup1);
    const sup2Token = await login(sup2);
    const stud1Token = await login(stud1);
    const stud2Token = await login(stud2);
    const stud3Token = await login(stud3);
    const stud4Token = await login(stud4);
    const stud5Token = await login(stud5);

    assert('Coordinator login succeeds', !!coordToken);
    assert('HOD login succeeds', !!hodToken);
    assert('Academic supervisor 1 login succeeds', !!sup1Token);
    assert('Academic supervisor 2 login succeeds', !!sup2Token);
    assert('Student1 login succeeds', !!stud1Token);
    assert('Student3 login succeeds', !!stud3Token);

    console.log('\n--- PLACEMENT SETUP ---');
    const p1 = await createPlacementAtLetterStage(prisma, { coordinator, student: stud1, org, academicYear, department, studentToken: stud1Token, coordToken });
    const p2 = await createPlacementAtLetterStage(prisma, { coordinator, student: stud2, org, academicYear, department, studentToken: stud2Token, coordToken });
    const p3 = await createPlacementAtLetterStage(prisma, { coordinator, student: stud3, org, academicYear, department, studentToken: stud3Token, coordToken });
    const p4 = await createPlacementAtLetterStage(prisma, { coordinator, student: stud4, org, academicYear, department, studentToken: stud4Token, coordToken });
    const p5 = await createPlacementAtLetterStage(prisma, { coordinator, student: stud5, org, academicYear, department, studentToken: stud5Token, coordToken });

    assert('Placement P1 created', !!p1);
    assert('Placement P2 created', !!p2);
    assert('Placement P3 created', !!p3);
    assert('Placement P4 (stays LETTER_GENERATED) created', !!p4);
    assert('Placement P5 created (reserved for HOD proposal)', !!p5);

    const a1 = await activatePlacement(p1, { studentToken: stud1Token, coordToken, prisma });
    const a2 = await activatePlacement(p2, { studentToken: stud2Token, coordToken, prisma });
    const a3 = await activatePlacement(p3, { studentToken: stud3Token, coordToken, prisma });
    const a5 = await activatePlacement(p5, { studentToken: stud5Token, coordToken, prisma });
    assert('P1 activated', a1 === true);
    assert('P2 activated', a2 === true);
    assert('P3 activated', a3 === true);
    assert('P5 activated', a5 === true);

    // ============================================================
    // A. AUTHENTICATION
    // ============================================================
    console.log('\n--- A. AUTHENTICATION TESTS ---');
    const noAuthList = await GET('/supervisor-assignments');
    assert('A1: Unauthenticated list denied (401)', noAuthList.status === 401);
    const noAuthPropose = await POST('/supervisor-assignments', null, { placementId: p1, academicSupervisorId: aS1.id });
    assert('A2: Unauthenticated propose denied (401)', noAuthPropose.status === 401);

    // ============================================================
    // B. ELIGIBLE SUPERVISORS + WORKLOAD (empty)
    // ============================================================
    console.log('\n--- B. ELIGIBLE SUPERVISORS ---');
    const eligible = await GET(`/supervisor-assignments/eligible-supervisors?academicYearId=${academicYear.id}`, coordToken);
    assert('B1: Coordinator lists eligible supervisors (200)', eligible.status === 200);
    assert('B2: Eligible list includes sup1', eligible.body?.data?.some((s) => s.id === aS1.id));
    assert('B3: Eligible list includes inactive-scope sup3', eligible.body?.data?.some((s) => s.id === aS3.id));
    assert('B4: Eligible list has currentWorkload field', typeof eligible.body?.data?.[0]?.currentWorkload === 'number');
    const eligibleHod = await GET(`/supervisor-assignments/eligible-supervisors?academicYearId=${academicYear.id}`, hodToken);
    assert('B5: HOD can list eligible supervisors (200)', eligibleHod.status === 200);
    const eligibleStudent = await GET(`/supervisor-assignments/eligible-supervisors?academicYearId=${academicYear.id}`, stud1Token);
    assert('B6: Student denied eligible supervisors (403)', eligibleStudent.status === 403);
    const wlEmpty = await GET(`/supervisor-assignments/workload?academicYearId=${academicYear.id}`, coordToken);
    // Scoped to this run's supervisors: a shared dev DB may hold unrelated assignments.
    const testSupIds = [aS1.id, aS2.id, aS3.id];
    assert('B7: Workload empty for test supervisors initially (200)', wlEmpty.status === 200
      && !wlEmpty.body?.data?.some((i) => testSupIds.includes(i.academicSupervisor.id)));

    // ============================================================
    // C. PROPOSE
    // ============================================================
    console.log('\n--- C. PROPOSE TESTS ---');
    const c0 = await GET('/supervisor-assignments', coordToken);
    assert('C0: Coordinator lists assignments (200)', c0.status === 200);

    const prop1 = await POST('/supervisor-assignments', coordToken, { placementId: p1, academicSupervisorId: aS1.id });
    assert('C1: Coordinator proposes sup1 for P1 (201)', prop1.status === 201);
    assert('C1: Proposal status is PROPOSED', prop1.body?.data?.status === 'PROPOSED');
    const prop1Id = prop1.body?.data?.id;

    const prop2 = await POST('/supervisor-assignments', coordToken, { placementId: p2, academicSupervisorId: aS1.id });
    assert('C2: Coordinator proposes sup1 for P2 (201)', prop2.status === 201);
    const prop2Id = prop2.body?.data?.id;

    const dupProp = await POST('/supervisor-assignments', coordToken, { placementId: p1, academicSupervisorId: aS2.id });
    assert('C3: Duplicate pending proposal rejected (409)', dupProp.status === 409);

    const nonActive = await POST('/supervisor-assignments', coordToken, { placementId: p4, academicSupervisorId: aS1.id });
    assert('C4: Proposal for non-ACTIVE placement rejected (422)', nonActive.status === 422);

    const inactiveSup = await POST('/supervisor-assignments', coordToken, { placementId: p2, academicSupervisorId: aSI.id });
    assert('C5: Proposal for inactive supervisor rejected (404)', inactiveSup.status === 404);

    const hodPropose = await POST('/supervisor-assignments', hodToken, { placementId: p5, academicSupervisorId: aS1.id });
    assert('C6: HOD proposes within own department (201)', hodPropose.status === 201);
    assert('C6: HOD proposal is PROPOSED and attributed to the HOD',
      hodPropose.body?.data?.status === 'PROPOSED' && hodPropose.body?.data?.assignedByUserId === hod.id);
    const hodPropId = hodPropose.body?.data?.id;

    const hodProposeDup = await POST('/supervisor-assignments', hodToken, { placementId: p1, academicSupervisorId: aS1.id });
    assert('C6: HOD blocked when an assignment is already proposed/approved (409)', hodProposeDup.status === 409);

    const hodSelfApprove = await POST(`/supervisor-assignments/${hodPropId}/approve`, hodToken, {});
    assert('C6: HOD cannot approve its own proposal (403)', hodSelfApprove.status === 403);

    const missing = await POST('/supervisor-assignments', coordToken, { placementId: p1 });
    assert('C7: Proposal missing supervisor rejected (422)', missing.status === 422);

    // ============================================================
    // D. HOD REJECT
    // ============================================================
    console.log('\n--- D. HOD REJECT TESTS ---');
    const rejectNoReason = await POST(`/supervisor-assignments/${prop2Id}/reject`, hodToken, {});
    assert('D1: Reject without reason rejected (422)', rejectNoReason.status === 422);

    const rejectRes = await POST(`/supervisor-assignments/${prop2Id}/reject`, hodToken, { reason: 'Supervisor workload already full' });
    assert('D2: HOD rejects proposal (200)', rejectRes.status === 200);
    assert('D2: Proposal status is REJECTED', rejectRes.body?.data?.status === 'REJECTED');

    const rejectAgain = await POST(`/supervisor-assignments/${prop2Id}/reject`, hodToken, { reason: 'again' });
    assert('D3: Rejecting an already-rejected proposal fails (422)', rejectAgain.status === 422);

    // ============================================================
    // E. HOD APPROVE
    // ============================================================
    console.log('\n--- E. HOD APPROVE TESTS ---');
    const approveRes = await POST(`/supervisor-assignments/${prop1Id}/approve`, hodToken, {});
    assert('E1: HOD approves proposal (200)', approveRes.status === 200);
    assert('E1: Proposal status is APPROVED', approveRes.body?.data?.status === 'APPROVED');
    assert('E1: approvedBy is set', !!approveRes.body?.data?.approvedBy?.id);

    const approveAgain = await POST(`/supervisor-assignments/${prop1Id}/approve`, hodToken, {});
    assert('E2: Approving an approved proposal fails (422)', approveAgain.status === 422);

    const stView = await GET(`/placements/${p1}/supervisor-assignment`, stud1Token);
    assert('E3: Student1 sees own supervisor sup1 (200)', stView.status === 200 && stView.body?.data?.academicSupervisor?.id === aS1.id);

    const stViewOther = await GET(`/placements/${p2}/supervisor-assignment`, stud1Token);
    assert('E4: Student1 cannot view Student2 placement supervisor (403)', stViewOther.status === 403);

    const stViewNoAuth = await GET(`/placements/${p1}/supervisor-assignment`, undefined);
    assert('E5: Unauthenticated student supervisor view denied (401)', stViewNoAuth.status === 401);

    const wlAfterApprove = await GET(`/supervisor-assignments/workload?academicYearId=${academicYear.id}`, coordToken);
    assert('E6: Workload reflects 1 approved (sup1=1)',
      wlAfterApprove.body?.data?.find((i) => i.academicSupervisor.id === aS1.id)?.currentWorkload === 1);

    // ============================================================
    // F. HOD ADJUST
    // ============================================================
    console.log('\n--- F. HOD ADJUST TESTS ---');
    const propP2 = await POST('/supervisor-assignments', coordToken, { placementId: p2, academicSupervisorId: aS1.id });
    assert('F1: Fresh proposal for P2 created (201)', propP2.status === 201);

    const adjustRes = await POST(`/supervisor-assignments/${propP2.body?.data?.id}/adjust`, hodToken, { academicSupervisorId: aS2.id, reason: 'Better specialization match' });
    assert('F2: HOD adjusts proposed supervisor (200)', adjustRes.status === 200);
    assert('F2: Adjustment returns a PROPOSED replacement with sup2', adjustRes.body?.data?.proposal?.status === 'PROPOSED'
      && adjustRes.body?.data?.proposal?.academicSupervisorId === aS2.id);
    assert('F2: Replacement is attributed to the HOD (no self-approval)',
      adjustRes.body?.data?.proposal?.assignedByUserId === hod.id
      && !adjustRes.body?.data?.proposal?.approvedByUserId);
    const replacementId = adjustRes.body?.data?.proposal?.id;

    const hodApproveOwn = await POST(`/supervisor-assignments/${replacementId}/approve`, hodToken, {});
    assert('F2: HOD cannot approve its own adjustment (403)', hodApproveOwn.status === 403);

    const coordCountersign = await POST(`/supervisor-assignments/${replacementId}/approve`, coordToken, {});
    assert('F2: Coordinator counter-signs HOD adjustment (200)', coordCountersign.status === 200
      && coordCountersign.body?.data?.status === 'APPROVED'
      && coordCountersign.body?.data?.academicSupervisorId === aS2.id);

    const oldAdjusted = await prisma.supervisorAssignment.findFirst({
      where: { placementId: p2, status: 'REJECTED' },
      orderBy: { updatedAt: 'desc' },
    });
    assert('F3: Original P2 proposal preserved as REJECTED (Adjusted)',
      !!oldAdjusted && oldAdjusted.notes?.includes('Adjusted by'));

    const propP3 = await POST('/supervisor-assignments', coordToken, { placementId: p3, academicSupervisorId: aS1.id });
    assert('F4: Proposal for P3 created (201)', propP3.status === 201);

    const adjustSame = await POST(`/supervisor-assignments/${propP3.body?.data?.id}/adjust`, hodToken, { academicSupervisorId: aS1.id });
    assert('F5: Adjust to same supervisor rejected (422)', adjustSame.status === 422);

    const approveP3 = await POST(`/supervisor-assignments/${propP3.body?.data?.id}/approve`, hodToken, {});
    assert('F6: HOD approves P3 proposal (200)', approveP3.status === 200 && approveP3.body?.data?.status === 'APPROVED');

    // ============================================================
    // G. REASSIGN
    // ============================================================
    console.log('\n--- G. REASSIGN TESTS ---');
    const reassign = await POST(`/supervisor-assignments/${prop1Id}/reassign`, coordToken, { academicSupervisorId: aS2.id, notes: 'Moved to match dept' });
    assert('G1: Coordinator proposes reassignment (201)', reassign.status === 201);
    assert('G1: Reassignment is PROPOSED', reassign.body?.data?.status === 'PROPOSED');
    const reassignId = reassign.body?.data?.id;

    const reassignSame = await POST(`/supervisor-assignments/${prop1Id}/reassign`, coordToken, { academicSupervisorId: aS1.id });
    assert('G2: Reassign to same supervisor rejected (422)', reassignSame.status === 422);

    const reassignRejected = await POST(`/supervisor-assignments/${prop2Id}/reassign`, coordToken, { academicSupervisorId: aS3.id });
    assert('G3: Reassign a non-APPROVED assignment rejected (422)', reassignRejected.status === 422);

    const hodReassign = await POST(`/supervisor-assignments/${propP3.body?.data?.id}/reassign`, hodToken, { academicSupervisorId: aS3.id, notes: 'HOD balancing workload' });
    assert('G4: HOD reassigns within own department (201)', hodReassign.status === 201);
    assert('G4: HOD reassignment is PROPOSED and attributed to the HOD', hodReassign.body?.data?.status === 'PROPOSED'
      && hodReassign.body?.data?.assignedByUserId === hod.id);

    const approveReassign = await POST(`/supervisor-assignments/${reassignId}/approve`, hodToken, {});
    assert('G5: HOD approves reassignment (200)', approveReassign.status === 200 && approveReassign.body?.data?.status === 'APPROVED');

    const oldAssign = await prisma.supervisorAssignment.findUnique({ where: { id: prop1Id } });
    assert('G6: Previous P1 assignment preserved as CANCELLED', oldAssign?.status === 'CANCELLED');

    const stViewAfter = await GET(`/placements/${p1}/supervisor-assignment`, stud1Token);
    assert('G7: Student1 now sees sup2 as supervisor (200)', stViewAfter.status === 200 && stViewAfter.body?.data?.academicSupervisor?.id === aS2.id);

    // ============================================================
    // H. WORKLOAD
    // ============================================================
    console.log('\n--- H. WORKLOAD TESTS ---');
    const wl = await GET(`/supervisor-assignments/workload?academicYearId=${academicYear.id}`, coordToken);
    assert('H1: Workload endpoint returns 200', wl.status === 200);
    const wlS2 = wl.body?.data?.find((i) => i.academicSupervisor.id === aS2.id);
    const wlS1 = wl.body?.data?.find((i) => i.academicSupervisor.id === aS1.id);
    assert('H2: sup2 workload is 2 (P1+P2)', wlS2?.currentWorkload === 2);
    assert('H3: sup1 workload is 1 (P3 only)', wlS1?.currentWorkload === 1);

    const wlSingle = await GET(`/supervisor-assignments/workload?academicYearId=${academicYear.id}&academicSupervisorId=${aS2.id}`, coordToken);
    assert('H4: Per-supervisor workload works', wlSingle.status === 200 && wlSingle.body?.data?.length === 1
      && wlSingle.body?.data?.[0]?.currentWorkload === 2);

    const wlBadYear = await GET(`/supervisor-assignments/workload?academicYearId=00000000-0000-0000-0000-000000000000`, coordToken);
    assert('H5: Workload with unknown academic year rejected (404)', wlBadYear.status === 404);

    const eligFinal = await GET(`/supervisor-assignments/eligible-supervisors?academicYearId=${academicYear.id}`, coordToken);
    const eligS3 = eligFinal.body?.data?.find((s) => s.id === aS3.id);
    assert('H6: Eligible list shows sup3 with zero workload', eligS3?.currentWorkload === 0);

    // ============================================================
    // I. ACADEMIC SUPERVISOR VIEW
    // ============================================================
    console.log('\n--- I. ACADEMIC SUPERVISOR VIEW TESTS ---');
    const meS2 = await GET('/supervisor-assignments/me', sup2Token);
    assert('I1: sup2 sees own active assignments (2)', meS2.status === 200 && meS2.body?.data?.length === 2);
    const meS1 = await GET('/supervisor-assignments/me', sup1Token);
    assert('I2: sup1 sees own active assignment (1)', meS1.status === 200 && meS1.body?.data?.length === 1
      && meS1.body?.data?.[0]?.placement?.id === p3);
    const supListAll = await GET('/supervisor-assignments', sup2Token);
    assert('I3: Academic supervisor denied global list (403)', supListAll.status === 403);
    const studMe = await GET('/supervisor-assignments/me', stud1Token);
    assert('I4: Student denied /me (403)', studMe.status === 403);

    // ============================================================
    // J. STUDENT VIEW / IDOR
    // ============================================================
    console.log('\n--- J. STUDENT VIEW TESTS ---');
    const j1 = await GET(`/placements/${p1}/supervisor-assignment`, stud1Token);
    assert('J1: Student1 final supervisor is sup2', j1.status === 200 && j1.body?.data?.academicSupervisor?.id === aS2.id);
    const fakeView = await GET(`/placements/00000000-0000-0000-0000-000000000000/supervisor-assignment`, stud1Token);
    assert('J2: IDOR with fake placement id (404)', fakeView.status === 404);

    // ============================================================
    // K. ROLE MATRIX / AUTHORIZATION
    // ============================================================
    console.log('\n--- K. AUTHORIZATION TESTS ---');
    const k1 = await POST('/supervisor-assignments', stud1Token, { placementId: p1, academicSupervisorId: aS1.id });
    assert('K1: Student cannot propose (403)', k1.status === 403);
    const k2 = await POST('/supervisor-assignments', sup2Token, { placementId: p1, academicSupervisorId: aS1.id });
    assert('K2: Academic supervisor cannot propose (403)', k2.status === 403);
    const k3 = await POST(`/supervisor-assignments/${prop1Id}/approve`, sup2Token, {});
    assert('K3: Academic supervisor cannot approve (403)', k3.status === 403);
    const k4 = await POST('/supervisor-assignments', hodToken, { placementId: p1, academicSupervisorId: aS1.id });
    assert('K4: HOD propose blocked when an assignment already exists (409)', k4.status === 409);
    const k5 = await POST(`/supervisor-assignments/${prop1Id}/approve`, coordToken, {});
    assert('K5: Coordinator cannot review their own proposal (403)', k5.status === 403);
    const k6 = await GET(`/supervisor-assignments/workload?academicYearId=${academicYear.id}`, stud1Token);
    assert('K6: Student denied workload (403)', k6.status === 403);

    // ============================================================
    // L. AUDIT + REGRESSION
    // ============================================================
    console.log('\n--- L. AUDIT + REGRESSION TESTS ---');
    const auditProposals = await prisma.auditLog.findMany({
      where: { action: 'SUPERVISOR_ASSIGNMENT_PROPOSED', entityType: 'SupervisorAssignment' },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });
    assert('L1: Proposal audit events exist', auditProposals.length >= 3);

    const auditApproved = await prisma.auditLog.findMany({
      where: { action: 'SUPERVISOR_ASSIGNMENT_APPROVED', entityType: 'SupervisorAssignment' },
      take: 10,
    });
    assert('L2: Approval audit events exist', auditApproved.length >= 2);

    const auditReassign = await prisma.auditLog.findMany({
      where: { action: 'SUPERVISOR_ASSIGNMENT_REASSIGNED', entityType: 'SupervisorAssignment' },
      take: 10,
    });
    assert('L3: Reassignment audit events exist', auditReassign.length >= 1);

    const regr1 = await GET('/placements', coordToken);
    assert('L4: Regression — placements list works (200)', regr1.status === 200);
    const regr2 = await GET('/placements/acceptance-submissions', coordToken);
    assert('L5: Regression — acceptance submissions list works (200)', regr2.status === 200);

    // ============================================================
    // M. ACCEPTANCE BYPASS GUARD
    // ============================================================
    console.log('\n--- M. ACCEPTANCE BYPASS GUARD ---');
    // P4 is still at LETTER_GENERATED with no acceptance document, so the
    // generic status endpoint must not be able to walk it into COMPANY_ACCEPTED.
    const bypass = await POST(`/placements/${p4}/status`, coordToken, { status: 'COMPANY_ACCEPTED' });
    assert('M1: Generic status cannot set COMPANY_ACCEPTED without a verified letter (409)', bypass.status === 409,
      `got ${bypass.status} ${JSON.stringify(bypass.body)}`);

    const p4After = await prisma.placement.findUnique({ where: { id: p4 }, select: { status: true } });
    assert('M2: Rejected bypass left P4 at LETTER_GENERATED', p4After?.status === 'LETTER_GENERATED');

    // Non-gated transitions must keep working.
    const cancel = await POST(`/placements/${p4}/status`, coordToken, { status: 'CANCELLED', reason: 'guard scope check' });
    assert('M3: Non-gated transition (CANCELLED) still allowed (200)', cancel.status === 200, `got ${cancel.status}`);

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