/**
 * Stage 17 integrated frontend/backend contract smoke.
 * Exercises the exact endpoints and response shapes the React UI consumes
 * (envelope, flat placement list, enriched details, options). Temporary
 * users/rows are deleted afterwards.
 */
import http from 'node:http';
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

const BASE = 'http://localhost:5000/api/v1';

function request(method, path, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const req = http.request(new URL(`${BASE}${path}`), { method, headers, agent: false }, (res) => {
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

let passed = 0, failed = 0;
const failures = [];
function assert(label, cond, detail = '') {
  if (cond) { passed++; console.log(`  PASS  ${label}`); }
  else { failed++; failures.push({ label, detail }); console.log(`  FAIL  ${label}  ${detail}`); }
}

const prisma = new PrismaClient();
const cleanup = { users: [], orgs: [], placements: [], requests: [], assignments: [], profiles: [], letters: [], documents: [], configs: [] };

const clean = (arr) => arr.filter(Boolean);

async function main() {
  const ts = Date.now();
  const pw = 'TestPass123!';
  const hash = await argon2.hash(pw);

  const mkUser = (first, role) => prisma.user.create({
    data: {
      firstName: first, lastName: 'I17', email: `${first.toLowerCase()}-i17-${ts}@t.local`,
      passwordHash: hash,
      roleAssignments: { create: { role: { connect: { role } } } },
    },
  });

  const coordinator = await mkUser('Coord', 'COORDINATOR');
  const stud = await mkUser('Stud', 'STUDENT');
  const hod = await mkUser('Hod', 'HOD');
  const as = await mkUser('AcSup', 'ACADEMIC_SUPERVISOR');
  const cs = await mkUser('CS', 'COMPANY_SUPERVISOR');
  cleanup.users.push(coordinator.id, stud.id, hod.id, as.id, cs.id);

  const semester = await prisma.semester.findFirst({ where: { isActive: true } });
  const academicYear = await prisma.academicYear.findFirst({ where: { isActive: true } });
  const department = await prisma.department.findFirst({ where: { isActive: true } });

  const org = await prisma.organization.create({
    data: { name: `I17-Org-${ts}`, organizationType: 'COMPANY', city: 'Test', isActive: true },
  });
  cleanup.orgs.push(org.id);

  // Student needs an active StudentProfile to create placement requests.
  const studentProfile = await prisma.studentProfile.create({
    data: {
      userId: stud.id,
      studentId: `STU-I17-${ts}`,
      departmentId: department.id,
      programName: 'Computer Engineering',
      academicLevel: 'YEAR_4',
    },
  });
  cleanup.profiles.push(studentProfile.id);

  const hodProfile = await prisma.hodProfile.create({ data: { userId: hod.id, departmentId: department.id, isActive: true } });
  const asProfile = await prisma.academicSupervisorProfile.create({ data: { userId: as.id, departmentId: department.id, isActive: true } });
  const csProfile = await prisma.companySupervisorProfile.create({ data: { userId: cs.id, organizationId: org.id, jobTitle: 'Mgr', isActive: true } });
  cleanup.profiles.push(hodProfile.id, asProfile.id, csProfile.id);

  const login = async (u) => (await request('POST', '/auth/login', { body: { email: u.email, password: pw } })).body?.data?.accessToken;
  const coordToken = await login(coordinator);
  const studToken = await login(stud);
  const hodToken = await login(hod);
  const asToken = await login(as);
  const csToken = await login(cs);
  assert('login: 5 roles get tokens', [coordToken, studToken, hodToken, asToken, csToken].every(Boolean));

  const me = await request('GET', '/auth/me', { token: studToken });
  assert('auth/me returns roles array', Array.isArray(me.body?.data?.roles) && me.body.data.roles.includes('STUDENT'));

  const mkReq = await request('POST', '/placement-requests', { token: studToken, body: { academicYearId: academicYear.id, departmentId: department.id, organizationId: org.id } });
  const reqId = mkReq.body?.data?.id;
  assert('placement request created', mkReq.status === 201 && !!reqId, JSON.stringify(mkReq.body));
  cleanup.requests.push(reqId);

  await request('POST', `/placement-requests/${reqId}/submit`, { token: studToken, body: {} });
  await request('POST', `/placement-requests/${reqId}/start-review`, { token: coordToken, body: {} });
  await request('POST', `/placement-requests/${reqId}/approve`, { token: coordToken, body: {} });

  const mkPl = await request('POST', '/placements/from-request', { token: coordToken, body: { placementRequestId: reqId, startDate: new Date().toISOString(), expectedEndDate: new Date(Date.now() + 120 * 86400000).toISOString() } });
  const pid = mkPl.body?.data?.id;
  assert('placement created from request', mkPl.status === 201 && !!pid, JSON.stringify(mkPl.body));
  cleanup.placements.push(pid);

  // Full lifecycle to ACTIVE (frontend AcceptanceAndActivationPage flow).
  await request('POST', `/placements/${pid}/status`, { token: coordToken, body: { status: 'UNDER_REVIEW' } });
  await request('POST', `/placements/${pid}/status`, { token: coordToken, body: { status: 'APPROVED' } });
  const letter = await request('POST', `/placements/${pid}/support-letter`, { token: coordToken, body: {} });
  assert('support letter generated (LETTER_GENERATED)', letter.status === 201 && !!letter.body?.data?.id, JSON.stringify(letter.body));
  const letterRow = await prisma.supportLetter.findFirst({ where: { placementId: pid } });
  if (letterRow) cleanup.letters.push(letterRow.id);

  const acc = await request('POST', `/placements/${pid}/acceptance`, { token: studToken, body: { fileName: `acc-${pid}.pdf`, mimeType: 'application/pdf', fileSize: 1024 } });
  assert('student submits acceptance', acc.status === 200 || acc.status === 201, JSON.stringify(acc.body));
  const accDoc = await prisma.document.findFirst({ where: { placementId: pid } });
  if (accDoc) cleanup.documents.push(accDoc.id);

  await request('POST', `/placements/${pid}/acceptance/review`, { token: coordToken, body: {} });
  await request('POST', `/placements/${pid}/acceptance/verify`, { token: coordToken, body: {} });
  const act = await request('POST', `/placements/${pid}/acceptance/activate`, { token: coordToken, body: {} });
  assert('placement activates (ACTIVE)', act.body?.data?.status === 'ACTIVE', JSON.stringify(act.body));

  // Flat placement list — fields the UI renders (student names, org, dept, year).
  const list = await request('GET', '/placements', { token: coordToken });
  const listItems = list.body?.data || [];
  const mine = listItems.find((p) => p.id === pid);
  assert('list envelope: data is the array', Array.isArray(listItems));
  assert('flat list includes student.user names', mine && mine.student?.user?.firstName === 'Stud', JSON.stringify(mine));
  assert('flat list includes organization.name', mine && !!mine.organization?.name);
  assert('flat list includes department.name', mine && !!mine.department?.name);
  assert('flat list includes academicYear.name', mine && !!mine.academicYear?.name);

  const hist = await request('GET', `/placements/${pid}/status-history`, { token: coordToken });
  assert('status-history returns raw array', Array.isArray(hist.body?.data) && hist.body.data.length > 0);

  // Assignment workflow + enriched detail (frontend SupervisorAssignmentDetailPage).
  const elig = await request('GET', '/supervisor-assignments/eligible-supervisors', { token: coordToken });
  assert('eligible-supervisors returns raw array with user + department', Array.isArray(elig.body?.data) && elig.body.data.some((s) => s.user && s.department), JSON.stringify(elig.body));

  const prop = await request('POST', '/supervisor-assignments', { token: coordToken, body: { placementId: pid, academicSupervisorId: asProfile.id } });
  const assignId = prop.body?.data?.id;
  assert('coordinator proposes assignment', prop.status === 201 && !!assignId, JSON.stringify(prop.body));
  cleanup.assignments.push(assignId);

  const appr = await request('POST', `/supervisor-assignments/${assignId}/approve`, { token: hodToken, body: {} });
  assert('HOD approves own-dept assignment', appr.status === 200 && appr.body?.data?.status === 'APPROVED', JSON.stringify(appr.body));

  const detail = await request('GET', `/supervisor-assignments/${assignId}`, { token: coordToken });
  const d = detail.body?.data;
  assert('assignment detail has placement.academicYear.name', d && d.placement?.academicYear?.name);
  assert('assignment detail has academicSupervisor.user', d && d.academicSupervisor?.user?.firstName === 'AcSup');

  const tpl = await request('GET', '/evaluation-templates', { token: csToken });
  const t = (tpl.body?.data || []).find((x) => x.evaluationType === 'COMPANY');
  assert('templates include criteria', t && Array.isArray(t.criteria) && t.criteria.length > 0, JSON.stringify(tpl.body));

  // Grade configuration must be in effect for the config endpoint to respond.
  const cfgRow = await prisma.gradeConfiguration.create({
    data: {
      name: `I17-Config-${ts}`,
      companyWeight: 0.4, academicWeight: 0.2, defenseWeight: 0.4, minimumPassScore: 60,
      isActive: true,
      effectiveFrom: new Date(Date.now() - 86400000),
      effectiveTo: new Date(Date.now() + 86400000),
    },
  });
  cleanup.configs.push(cfgRow.id);
  const cfg = await request('GET', '/final-results/config', { token: coordToken });
  assert('grade config exposes companyWeight', cfg.status === 200 && typeof cfg.body?.data?.companyWeight === 'number', JSON.stringify(cfg.body));

  return;
}

main()
  .then(async () => {
    try {
      const assignments = clean(cleanup.assignments);
      const placements = clean(cleanup.placements);
      await prisma.supervisorAssignment.deleteMany({ where: { id: { in: assignments } } });
      await prisma.supportLetter.deleteMany({ where: { id: { in: clean(cleanup.letters) } } });
      await prisma.document.deleteMany({ where: { id: { in: clean(cleanup.documents) } } });
      await prisma.placementStatusHistory.deleteMany({ where: { placementId: { in: placements } } });
      await prisma.placement.deleteMany({ where: { id: { in: placements } } });
      await prisma.gradeConfiguration.deleteMany({ where: { id: { in: clean(cleanup.configs) } } });
      await prisma.placementRequest.deleteMany({ where: { id: { in: clean(cleanup.requests) } } });
      await prisma.academicSupervisorProfile.deleteMany({ where: { id: { in: clean(cleanup.profiles) } } });
      await prisma.companySupervisorProfile.deleteMany({ where: { id: { in: clean(cleanup.profiles) } } });
      await prisma.hodProfile.deleteMany({ where: { id: { in: clean(cleanup.profiles) } } });
      await prisma.organization.deleteMany({ where: { id: { in: clean(cleanup.orgs) } } });
      await prisma.auditLog.deleteMany({ where: { userId: { in: clean(cleanup.users) } } });
      await prisma.studentProfile.deleteMany({ where: { userId: { in: clean(cleanup.users) } } });
      await prisma.userRoleAssignment.deleteMany({ where: { userId: { in: clean(cleanup.users) } } });
      await prisma.user.deleteMany({ where: { id: { in: clean(cleanup.users) } } });
    } catch (e) { console.log('WARN cleanup:', e.message); }
    await prisma.$disconnect();
    console.log(`\n=== INTEGRATED SMOKE: ${passed} passed, ${failed} failed ===`);
    for (const f of failures) console.log(`  - ${f.label}  ${f.detail}`);
    process.exit(failed ? 1 : 0);
  })
  .catch((e) => { console.error('FATAL', e); process.exit(1); });