import http from 'node:http';
import fs from 'node:fs';
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

const BASE = 'http://localhost:5000/api/v1';
const prisma = new PrismaClient();
const ts = Date.now();
const ids = { users: [], orgs: [], placements: [], studentProfiles: [], asProfiles: [], csProfiles: [], hodProfiles: [] };
let passed = 0, failed = 0;
const failures = [];
function assert(label, cond, detail = '') {
  if (cond) { passed++; console.log(`  PASS  ${label}`); }
  else { failed++; failures.push(label); console.log(`  FAIL  ${label}  ${detail}`); }
}

function request(method, path, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const req = http.request(new URL(`${BASE}${path}`), { method, headers, agent: false }, (res) => {
      let d = '';
      res.on('data', (c) => (d += c));
      res.on('end', () => { try { resolve({ status: res.statusCode, body: JSON.parse(d) }); } catch { resolve({ status: res.statusCode, body: d }); } });
      res.on('error', (e) => resolve({ status: 0, body: `RESET: ${e.message}` }));
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}
const GET = (p, t) => request('GET', p, { token: t });
const login = async (email) => (await POST('/auth/login', null, { email, password: 'TestPass123!' })).body?.data?.accessToken;
const POST = (p, t, b) => request('POST', p, { token: t, body: b });

const mkUser = async (first, last, email, role, extra = {}) => {
  const u = await prisma.user.create({
    data: {
      firstName: first, lastName: last, email,
      passwordHash: await argon2.hash('TestPass123!'),
      roleAssignments: { create: { role: { connect: { role } } } },
      ...extra,
    },
  });
  ids.users.push(u.id);
  return u;
};

try {
  const year = await prisma.academicYear.findFirst({ where: { isActive: true } });
  const dept = await prisma.department.findFirst({ where: { isActive: true } });
  const period = await prisma.internshipPeriod.findFirst({ where: { academicYearId: year.id } });
  if (!year || !dept) throw new Error('seed missing');

  const org = await prisma.organization.create({ data: { name: `DraftPrivOrg-${ts}`, organizationType: 'COMPANY', city: 'Istanbul', isActive: true } });
  ids.orgs.push(org.id);

  const student = await mkUser('DP', 'Student', `dp-stu-${ts}@t.local`, 'STUDENT');
  const asUser = await mkUser('DP', 'Academic', `dp-as-${ts}@t.local`, 'ACADEMIC_SUPERVISOR');
  const csUser = await mkUser('DP', 'Company', `dp-cs-${ts}@t.local`, 'COMPANY_SUPERVISOR');
  const hodUser = await mkUser('DP', 'Hod', `dp-hod-${ts}@t.local`, 'HOD');

  const sp = await prisma.studentProfile.create({ data: { userId: student.id, studentId: `DP-${ts}`, departmentId: dept.id, programName: 'Computer Engineering', academicLevel: 'YEAR_4' } });
  ids.studentProfiles.push(sp.id);
  const asp = await prisma.academicSupervisorProfile.create({ data: { userId: asUser.id, departmentId: dept.id, isActive: true } });
  ids.asProfiles.push(asp.id);
  const csp = await prisma.companySupervisorProfile.create({ data: { userId: csUser.id, organizationId: org.id, isActive: true } });
  ids.csProfiles.push(csp.id);
  const hp = await prisma.hodProfile.create({ data: { userId: hodUser.id, departmentId: dept.id, isActive: true } });
  ids.hodProfiles.push(hp.id);

  const placement = await prisma.placement.create({
    data: {
      studentId: sp.id, organizationId: org.id, academicYearId: year.id,
      departmentId: dept.id, internshipPeriodId: period?.id ?? null,
      startDate: new Date(), expectedEndDate: new Date(Date.now() + 90 * 86400000),
      status: 'ACTIVE', companySupervisorId: csp.id,
    },
  });
  ids.placements.push(placement.id);
  await prisma.supervisorAssignment.create({
    data: { placementId: placement.id, academicSupervisorId: asp.id, status: 'APPROVED', assignedByUserId: asUser.id, approvedByUserId: asUser.id, approvedAt: new Date() },
  });

  // DRAFT + SUBMITTED records across the three report types.
  const today = new Date();
  const day = (n) => new Date(today.getTime() - n * 86400000);
  const base = { placementId: placement.id };
  const weekly = {
    draft: await prisma.weeklyReport.create({ data: { ...base, weekNumber: 1, weekStartDate: day(7), weekEndDate: day(1), summary: 'draft', learningOutcomes: 'x', challenges: 'x', studentReflection: 'x', status: 'DRAFT' } }),
    submitted: await prisma.weeklyReport.create({ data: { ...base, weekNumber: 2, weekStartDate: day(14), weekEndDate: day(8), summary: 'submitted', learningOutcomes: 'x', challenges: 'x', studentReflection: 'x', status: 'SUBMITTED', submittedAt: new Date() } }),
  };
  const progress = {
    draft: await prisma.progressReport.create({ data: { ...base, reportType: 'MONTHLY', periodStartDate: day(30), periodEndDate: day(1), status: 'DRAFT', summary: 'draft', challenges: 'x', learningOutcomes: 'x', hoursWorked: 4 } }),
    submitted: await prisma.progressReport.create({ data: { ...base, reportType: 'MONTHLY', periodStartDate: day(60), periodEndDate: day(31), status: 'SUBMITTED', summary: 'submitted', challenges: 'x', learningOutcomes: 'y', hoursWorked: 5, submittedAt: new Date() } }),
  };
  const daily = {
    draft: await prisma.dailyActivity.create({ data: { ...base, activityDate: day(3), weekNumber: 1, activities: 'x', status: 'DRAFT' } }),
    submitted: await prisma.dailyActivity.create({ data: { ...base, activityDate: day(2), weekNumber: 1, activities: 'y', status: 'SUBMITTED', submittedAt: new Date() } }),
  };

  const asToken = await login(asUser.email);
  const csToken = await login(csUser.email);
  const stToken = await login(student.email);
  const hodToken = await login(hodUser.email);
  assert('logins ok', !!(asToken && csToken && stToken && hodToken));

  const has = (res, id) => (res.body?.data?.items || res.body?.data || []).some((r) => r.id === id);

  console.log('\n--- ACADEMIC SUPERVISOR ---');
  for (const [name, listPath, draft, sub] of [
    ['weekly', '/weekly-reports', weekly.draft, weekly.submitted],
    ['progress', '/progress-reports', progress.draft, progress.submitted],
    ['daily', '/daily-activities', daily.draft, daily.submitted],
  ]) {
    const l = await GET(listPath, asToken);
    assert(`${name} list: DRAFT hidden from academic supervisor`, !has(l, draft.id), `status=${l.status}`);
    assert(`${name} list: SUBMITTED visible to academic supervisor`, has(l, sub.id), `status=${l.status}`);
    const d = await GET(`${listPath}/${draft.id}`, asToken);
    assert(`${name} detail: DRAFT returns 404 for academic supervisor`, d.status === 404, `got ${d.status}`);
    const s = await GET(`${listPath}/${sub.id}`, asToken);
    assert(`${name} detail: SUBMITTED readable by academic supervisor`, s.status === 200, `got ${s.status}`);
  }

  console.log('\n--- COMPANY SUPERVISOR ---');
  for (const [name, listPath, draft, sub] of [
    ['weekly', '/weekly-reports', weekly.draft, weekly.submitted],
    ['progress', '/progress-reports', progress.draft, progress.submitted],
    ['daily', '/daily-activities', daily.draft, daily.submitted],
  ]) {
    const l = await GET(listPath, csToken);
    assert(`${name} list: DRAFT hidden from company supervisor`, !has(l, draft.id), `status=${l.status}`);
    assert(`${name} list: SUBMITTED visible to company supervisor`, has(l, sub.id), `status=${l.status}`);
    const d = await GET(`${listPath}/${draft.id}`, csToken);
    assert(`${name} detail: DRAFT returns 404 for company supervisor`, d.status === 404, `got ${d.status}`);
  }

  console.log('\n--- STUDENT (own draft must stay visible) ---');
  for (const [name, listPath, draft] of [
    ['weekly', '/weekly-reports', weekly.draft],
    ['progress', '/progress-reports', progress.draft],
    ['daily', '/daily-activities', daily.draft],
  ]) {
    const l = await GET(listPath, stToken);
    assert(`${name} list: student still sees own DRAFT`, has(l, draft.id), `status=${l.status}`);
    const d = await GET(`${listPath}/${draft.id}`, stToken);
    assert(`${name} detail: student can open own DRAFT`, d.status === 200, `got ${d.status}`);
  }

  console.log('\n--- HOD (staff oversight unchanged) ---');
  const wl = await GET('/weekly-reports', hodToken);
  assert('weekly list: HOD still sees DRAFT in own department', has(wl, weekly.draft.id), `status=${wl.status}`);
  const wd = await GET(`/weekly-reports/${weekly.draft.id}`, hodToken);
  assert('weekly detail: HOD can open DRAFT in own department', wd.status === 200, `got ${wd.status}`);

  console.log('\n--- EXPLICIT ?status=DRAFT CANNOT LEAK ---');
  for (const [name, listPath, draft] of [
    ['weekly', '/weekly-reports', weekly.draft],
    ['progress', '/progress-reports', progress.draft],
    ['daily', '/daily-activities', daily.draft],
  ]) {
    const l = await GET(`${listPath}?status=DRAFT`, asToken);
    assert(`${name}: academic supervisor filtering status=DRAFT returns nothing`, !has(l, draft.id), `status=${l.status}`);
  }
} catch (e) {
  failed++;
  failures.push(`EXCEPTION: ${e.message}`);
  console.log('EXCEPTION:', e.message);
}

try {
  if (ids.placements.length) {
    await prisma.supervisorAssignment.deleteMany({ where: { placementId: { in: ids.placements } } });
    await prisma.placement.deleteMany({ where: { id: { in: ids.placements } } });
  }
  await prisma.weeklyReport.deleteMany({ where: { placementId: { in: ids.placements } } });
  await prisma.progressReport.deleteMany({ where: { placementId: { in: ids.placements } } });
  await prisma.dailyActivity.deleteMany({ where: { placementId: { in: ids.placements } } });
  await prisma.studentProfile.deleteMany({ where: { id: { in: ids.studentProfiles } } });
  await prisma.academicSupervisorProfile.deleteMany({ where: { id: { in: ids.asProfiles } } });
  await prisma.companySupervisorProfile.deleteMany({ where: { id: { in: ids.csProfiles } } });
  await prisma.hodProfile.deleteMany({ where: { id: { in: ids.hodProfiles } } });
  await prisma.organization.deleteMany({ where: { id: { in: ids.orgs } } });
  await prisma.userRoleAssignment.deleteMany({ where: { userId: { in: ids.users } } });
  await prisma.user.deleteMany({ where: { id: { in: ids.users } } });
  console.log('\ncleanup done');
} catch (e) {
  console.log('cleanup warning:', e.message.split('\n')[0]);
}

console.log(`\n=== RESULTS: ${passed} passed, ${failed} failed ===`);
if (failures.length) { console.log('Failures:'); failures.forEach((f) => console.log('  - ' + f)); }
await prisma.$disconnect();
