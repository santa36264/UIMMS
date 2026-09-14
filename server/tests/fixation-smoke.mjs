/**
 * Master Fixation smoke suite — covers every module added in the fixation
 * task: user profile, document management (multipart + download + review),
 * final report workflow, grade configuration management, opportunities,
 * catalogs, analytics, audit-log read/export, and the company evaluation
 * magic-link flow. Temporary users/rows/files are removed afterwards.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

const BASE = 'http://localhost:5000/api/v1';

function request(method, urlPath, { token, body } = {}) {
  return new Promise((resolve, reject) => {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const req = http.request(new URL(`${BASE}${urlPath}`), { method, headers, agent: false }, (res) => {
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

function uploadFile(urlPath, token, file, fields) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields || {})) form.append(k, String(v));
  form.append('file', new Blob([file.buffer], { type: file.mimeType }), file.name);
  return fetch(`${BASE}${urlPath}`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  }).then(async (res) => ({ status: res.status, body: await res.json() }));
}

let passed = 0, failed = 0;
const failures = [];
function assert(label, cond, detail = '') {
  if (cond) { passed++; console.log(`  PASS  ${label}`); }
  else { failed++; failures.push({ label, detail }); console.log(`  FAIL  ${label}  ${detail}`); }
}

const prisma = new PrismaClient();
const cleanup = { users: [], orgs: [], placements: [], requests: [], documents: [], letters: [], configs: [] };
const clean = (arr) => arr.filter(Boolean);

function listFiles() {
  const out = new Set();
  for (const dir of ['storage/documents', 'storage/support-letters']) {
    const abs = path.resolve(dir);
    if (!fs.existsSync(abs)) continue;
    for (const f of fs.readdirSync(abs)) out.add(path.join(abs, f));
  }
  return out;
}

async function removeNewFiles(before) {
  for (const dir of ['storage/documents', 'storage/support-letters']) {
    const abs = path.resolve(dir);
    if (!fs.existsSync(abs)) continue;
    for (const f of fs.readdirSync(abs)) {
      const fp = path.join(abs, f);
      if (!before.has(fp)) { try { fs.unlinkSync(fp); } catch { /* ignore */ } }
    }
  }
}

async function main() {
  const ts = Date.now();
  const pw = 'TestPass123!';
  const hash = await argon2.hash(pw);
  const mkUser = (first, role) => prisma.user.create({
    data: {
      firstName: first, lastName: 'Fix', email: `${first.toLowerCase()}-fix-${ts}@t.local`,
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
  const department2 = await prisma.department.findFirst({ where: { isActive: true, id: { not: department.id } } });

  const org = await prisma.organization.create({
    data: { name: `Fix-Org-${ts}`, organizationType: 'COMPANY', city: 'Test', isActive: true },
  });
  const org2 = await prisma.organization.create({
    data: { name: `Fix-Org2-${ts}`, organizationType: 'COMPANY', city: 'Test', isActive: true },
  });
  cleanup.orgs.push(org.id, org2.id);

  await prisma.studentProfile.create({
    data: { userId: stud.id, studentId: `STU-FIX-${ts}`, departmentId: department.id, programName: 'Computer Engineering', academicLevel: 'YEAR_4' },
  });
  await prisma.hodProfile.create({ data: { userId: hod.id, departmentId: department.id, isActive: true } });
  await prisma.academicSupervisorProfile.create({ data: { userId: as.id, departmentId: department.id, isActive: true } });
  await prisma.companySupervisorProfile.create({ data: { userId: cs.id, organizationId: org.id, jobTitle: 'Mgr', isActive: true } });

  const login = async (u) => (await request('POST', '/auth/login', { body: { email: u.email, password: pw } })).body?.data?.accessToken;
  const coordToken = await login(coordinator);
  const studToken = await login(stud);
  const hodToken = await login(hod);
  const csToken = await login(cs);
  assert('login: coordinate/student/hod/cs tokens', [coordToken, studToken, hodToken, csToken].every(Boolean));

  // ============================================================
  // PLACEMENT lifecycle → ACTIVE (shared fixture)
  // ============================================================
  const mkReq = await request('POST', '/placement-requests', { token: studToken, body: { academicYearId: academicYear.id, departmentId: department.id, organizationId: org.id } });
  const reqId = mkReq.body?.data?.id;
  cleanup.requests.push(reqId);
  await request('POST', `/placement-requests/${reqId}/submit`, { token: studToken, body: {} });
  await request('POST', `/placement-requests/${reqId}/start-review`, { token: coordToken, body: {} });
  await request('POST', `/placement-requests/${reqId}/approve`, { token: coordToken, body: {} });
  const mkPl = await request('POST', '/placements/from-request', { token: coordToken, body: { placementRequestId: reqId, startDate: new Date().toISOString(), expectedEndDate: new Date(Date.now() + 120 * 86400000).toISOString() } });
  const pid = mkPl.body?.data?.id;
  cleanup.placements.push(pid);
  await request('POST', `/placements/${pid}/status`, { token: coordToken, body: { status: 'UNDER_REVIEW' } });
  await request('POST', `/placements/${pid}/status`, { token: coordToken, body: { status: 'APPROVED' } });
  await request('POST', `/placements/${pid}/support-letter`, { token: coordToken, body: {} });
  const letterRow = await prisma.supportLetter.findFirst({ where: { placementId: pid } });
  if (letterRow) cleanup.letters.push(letterRow.id);
  const acc = await request('POST', `/placements/${pid}/acceptance`, { token: studToken, body: { fileName: `acc-${ts}.pdf`, mimeType: 'application/pdf', fileSize: 1024 } });
  assert('acceptance submitted (fixture)', acc.status === 200 || acc.status === 201, String(acc.status));
  await request('POST', `/placements/${pid}/acceptance/review`, { token: coordToken, body: {} });
  await request('POST', `/placements/${pid}/acceptance/verify`, { token: coordToken, body: {} });
  const act = await request('POST', `/placements/${pid}/acceptance/activate`, { token: coordToken, body: {} });
  assert('placement ACTIVE (fixture)', act.body?.data?.status === 'ACTIVE', JSON.stringify(act.body));

  // ============================================================
  // A2 — USER PROFILE
  // ============================================================
  const me = await request('GET', '/users/me', { token: studToken });
  assert('GET /users/me roles + student context', me.status === 200 && me.body?.data?.roles?.includes('STUDENT') && me.body.data.profile?.student?.studentId, JSON.stringify(me.body).slice(0, 200));
  const patch = await request('PATCH', '/users/me', { token: studToken, body: { firstName: 'StudPatched' } });
  assert('PATCH /users/me updates firstName', patch.status === 200 && patch.body?.data?.firstName === 'StudPatched', JSON.stringify(patch.body));
  const badPatch = await request('PATCH', '/users/me', { token: studToken, body: { role: 'COORDINATOR' } });
  assert('PATCH /users/me rejects role field (422)', badPatch.status === 422, JSON.stringify(badPatch.body));

  // ============================================================
  // B1 — DOCUMENTS (multipart upload, list, download, review)
  // ============================================================
  const pdfBytes = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(400, 0x41), Buffer.from('\n%%EOF')]);
  const upload = await uploadFile(`/placements/${pid}/documents`, studToken, { buffer: pdfBytes, name: 'host-agreement.pdf', mimeType: 'application/pdf' }, { type: 'HOST_AGREEMENT' });
  const docId = upload.body?.data?.id;
  assert('upload HOST_AGREEMENT (201)', upload.status === 201 && !!docId, JSON.stringify(upload.body));
  cleanup.documents.push(docId);
  assert('upload response hides filePath', upload.body?.data?.filePath === undefined);

  const badUpload = await uploadFile(`/placements/${pid}/documents`, studToken, { buffer: Buffer.from('hello world not a pdf at all'), name: 'x.pdf', mimeType: 'application/pdf' }, { type: 'HOST_AGREEMENT' });
  assert('non-PDF content rejected (415)', badUpload.status === 415, JSON.stringify(badUpload.body).slice(0, 200));

  const listDocs = await request('GET', `/placements/${pid}/documents`, { token: studToken });
  assert('list documents raw array', Array.isArray(listDocs.body?.data) && listDocs.body.data.length >= 1, JSON.stringify(listDocs.body).slice(0, 200));

  const meta = await request('GET', `/documents/${docId}`, { token: studToken });
  assert('get document metadata', meta.status === 200 && meta.body?.data?.type === 'HOST_AGREEMENT', JSON.stringify(meta.body));

  const dl = await request('GET', `/documents/${docId}/file`, { token: studToken });
  assert('download returns file bytes', dl.status === 200 && dl.body.slice(0, 5) === '%PDF-', String(dl.body).slice(0, 20));

  const revGood = await request('PATCH', `/documents/${docId}`, { token: coordToken, body: { status: 'VERIFIED' } });
  assert('coordinator verifies document', revGood.status === 200 && revGood.body?.data?.status === 'VERIFIED', JSON.stringify(revGood.body));

  const badReject = await request('PATCH', `/documents/${docId}`, { token: coordToken, body: { status: 'REJECTED' } });
  assert('reject requires reason (422)', badReject.status === 422, JSON.stringify(badReject.body));

  if (department2) {
    const hod2 = await mkUser('Hod2', 'HOD');
    cleanup.users.push(hod2.id);
    await prisma.hodProfile.create({ data: { userId: hod2.id, departmentId: department2.id, isActive: true } });
    const hod2Token = await login(hod2);
    const otherDocs = await request('GET', `/placements/${pid}/documents`, { token: hod2Token });
    assert('HOD other-dept denied placement docs', [403, 404].includes(otherDocs.status), JSON.stringify(otherDocs.body));
  }

  // ============================================================
  // B2 — FINAL REPORT workflow
  // ============================================================
  const frUpload = await uploadFile(`/placements/${pid}/documents`, studToken, { buffer: pdfBytes, name: 'report.pdf', mimeType: 'application/pdf' }, { type: 'FINAL_REPORT' });
  const frDocId = frUpload.body?.data?.id;
  assert('FINAL_REPORT doc uploaded', frUpload.status === 201 && !!frDocId, JSON.stringify(frUpload.body));
  cleanup.documents.push(frDocId);

  const sub = await request('POST', `/placements/${pid}/final-report`, { token: studToken, body: { documentId: frDocId } });
  assert('final report submitted (201)', sub.status === 201 && sub.body?.data?.status === 'SUBMITTED', JSON.stringify(sub.body));
  const frId = sub.body?.data?.id;

  const dup = await request('POST', `/placements/${pid}/final-report`, { token: studToken, body: { documentId: frDocId } });
  assert('duplicate final report → 409', dup.status === 409, JSON.stringify(dup.body));

  const getFr = await request('GET', `/placements/${pid}/final-report`, { token: studToken });
  assert('GET final-report returns record', getFr.status === 200 && getFr.body?.data?.id === frId, JSON.stringify(getFr.body).slice(0, 200));

  const startReview = await request('PATCH', `/final-reports/${frId}`, { token: coordToken, body: { status: 'UNDER_REVIEW' } });
  assert('coordinator starts review', startReview.status === 200 && startReview.body?.data?.status === 'UNDER_REVIEW', JSON.stringify(startReview.body));

  const approveFr = await request('PATCH', `/final-reports/${frId}`, { token: coordToken, body: { status: 'APPROVED' } });
  assert('coordinator approves final report', approveFr.status === 200 && approveFr.body?.data?.status === 'APPROVED', JSON.stringify(approveFr.body));

  // ============================================================
  // B3 — GRADE CONFIGURATION
  // ============================================================
  const cfg = await request('POST', '/grade-configurations', { token: coordToken, body: { name: `Fix-Cfg-${ts}`, companyWeight: 0.4, academicWeight: 0.2, defenseWeight: 0.4, minimumPassScore: 60, isActive: true, effectiveFrom: new Date(Date.now() - 86400000).toISOString(), effectiveTo: new Date(Date.now() + 30 * 86400000).toISOString() } });
  assert('create grade configuration (201)', cfg.status === 201 && cfg.body?.data?.isActive === true, JSON.stringify(cfg.body));
  const cfgId = cfg.body?.data?.id;
  cleanup.configs.push(cfgId);

  const badCfg = await request('POST', '/grade-configurations', { token: coordToken, body: { name: 'Bad', companyWeight: 0.9, academicWeight: 0.2, defenseWeight: 0.4, minimumPassScore: 60, effectiveFrom: new Date().toISOString() } });
  assert('weights not summing to 1 → 422', badCfg.status === 422, JSON.stringify(badCfg.body).slice(0, 200));

  const listCfgs = await request('GET', '/grade-configurations', { token: coordToken });
  assert('grade config list + meta', listCfgs.status === 200 && Array.isArray(listCfgs.body?.data) && listCfgs.body?.meta && typeof listCfgs.body.meta.total === 'number', JSON.stringify(listCfgs.body).slice(0, 200));

  const current = await request('GET', '/grade-configurations/current', { token: coordToken });
  assert('current active config', current.status === 200 && current.body?.data?.id === cfgId, JSON.stringify(current.body).slice(0, 150));

  const stuCfg = await request('GET', '/grade-configurations', { token: studToken });
  assert('student blocked from grade configs (403)', stuCfg.status === 403, JSON.stringify(stuCfg.body).slice(0, 150));

  // ============================================================
  // B4 — OPPORTUNITIES
  // ============================================================
  const opp = await request('POST', '/opportunities', { token: coordToken, body: { organizationId: org.id, title: `Fix-Intern-${ts}`, description: 'Test opportunity', departmentId: department.id, availableSlots: 3, startDate: new Date(Date.now() + 10 * 86400000).toISOString(), endDate: new Date(Date.now() + 100 * 86400000).toISOString(), applicationDeadline: new Date(Date.now() + 5 * 86400000).toISOString() } });
  assert('create opportunity (201)', opp.status === 201 && !!opp.body?.data?.id, JSON.stringify(opp.body));
  const oppId = opp.body?.data?.id;

  const leakedOpp = await request('POST', '/opportunities', { token: csToken, body: { organizationId: org2.id, title: `No-${ts}`, availableSlots: 1, startDate: new Date().toISOString(), endDate: new Date(Date.now() + 50 * 86400000).toISOString() } });
  assert('CS posting for other org rejected (403)', leakedOpp.status === 403, JSON.stringify(leakedOpp.body).slice(0, 150));

  const csOpp = await request('POST', '/opportunities', { token: csToken, body: { organizationId: org.id, title: `CS-Opp-${ts}`, availableSlots: 2, startDate: new Date().toISOString(), endDate: new Date(Date.now() + 60 * 86400000).toISOString() } });
  assert('CS can post own-org opportunity (201)', csOpp.status === 201, JSON.stringify(csOpp.body).slice(0, 150));

  const listOpps = await request('GET', '/opportunities?status=OPEN', { token: studToken });
  assert('student browses opportunities', listOpps.status === 200 && Array.isArray(listOpps.body?.data), JSON.stringify(listOpps.body).slice(0, 150));

  const updOpp = await request('PATCH', `/opportunities/${oppId}`, { token: coordToken, body: { status: 'CLOSED' } });
  assert('update opportunity status', updOpp.status === 200 && updOpp.body?.data?.status === 'CLOSED', JSON.stringify(updOpp.body));

  // ============================================================
  // B5 — CATALOGS
  // ============================================================
  const depts = await request('GET', '/catalogs/departments', { token: studToken });
  assert('catalog departments returns array', depts.status === 200 && Array.isArray(depts.body?.data) && depts.body.data.length > 0);
  const years = await request('GET', '/catalogs/academic-years', { token: studToken });
  assert('catalog academic years returns array', years.status === 200 && Array.isArray(years.body?.data));
  const sems = await request('GET', '/catalogs/semesters', { token: studToken });
  assert('catalog semesters returns array', sems.status === 200 && Array.isArray(sems.body?.data));

  // ============================================================
  // C1 — ANALYTICS
  // ============================================================
  const anPlace = await request('GET', '/analytics/placements', { token: coordToken });
  assert('analytics placements summary', anPlace.status === 200 && typeof anPlace.body?.data?.total === 'number', JSON.stringify(anPlace.body).slice(0, 150));
  const anComp = await request('GET', '/analytics/completion', { token: coordToken });
  assert('analytics completion summary', anComp.status === 200 && typeof anComp.body?.data?.completionRate === 'number', JSON.stringify(anComp.body).slice(0, 150));
  const anGrade = await request('GET', '/analytics/grades', { token: coordToken });
  assert('analytics grades summary', anGrade.status === 200 && typeof anGrade.body?.data?.total === 'number', JSON.stringify(anGrade.body).slice(0, 150));
  const anOrgs = await request('GET', '/analytics/organizations', { token: coordToken });
  assert('analytics organizations summary', anOrgs.status === 200 && Array.isArray(anOrgs.body?.data), JSON.stringify(anOrgs.body).slice(0, 150));
  const studAn = await request('GET', '/analytics/placements', { token: studToken });
  assert('student blocked from analytics (403)', studAn.status === 403);

  // ============================================================
  // C2 — AUDIT LOG READ
  // ============================================================
  const logs = await request('GET', '/audit-logs?limit=100', { token: coordToken });
  assert('coordinator reads audit logs', logs.status === 200 && Array.isArray(logs.body?.data) && logs.body.data.length > 0, JSON.stringify(logs.body).slice(0, 150));
  const csv = await request('GET', '/audit-logs/export', { token: coordToken });
  assert('audit log CSV export header', csv.status === 200 && String(csv.body).startsWith('"id","action","entityType"'));
  const stuLogs = await request('GET', '/audit-logs', { token: studToken });
  assert('student blocked from audit logs (403)', stuLogs.status === 403);
  const hodLogs = await request('GET', '/audit-logs', { token: hodToken });
  assert('HOD can read audit logs', hodLogs.status === 200 && Array.isArray(hodLogs.body?.data), JSON.stringify(hodLogs.body).slice(0, 150));

  // ============================================================
  // D — COMPANY EVALUATION MAGIC LINK
  // ============================================================
  const gen = await request('POST', `/placements/${pid}/evaluation-tokens`, { token: coordToken, body: {} });
  const rawToken = gen.body?.data?.token;
  assert('magic-link token generated (201)', gen.status === 201 && !!rawToken, JSON.stringify(gen.body));

  const gen2 = await request('POST', `/placements/${pid}/evaluation-tokens`, { token: coordToken, body: {} });
  assert('duplicate valid token → 409', gen2.status === 409, JSON.stringify(gen2.body).slice(0, 150));

  const form = await request('GET', `/public/company-evaluations/${rawToken}`, { token: undefined });
  const formData = form.body?.data;
  assert('public GET form (org + criteria, no student data)', form.status === 200 && formData?.organization?.name && Array.isArray(formData?.template?.criteria) && formData.template.criteria.length > 0 && !JSON.stringify(formData).includes('Stud'), (form.body?.slice ? form.body.slice(0, 200) : JSON.stringify(form.body).slice(0, 200)));

  const tplId = formData.template.id;
  const scores = formData.template.criteria.map((c) => ({ criterionId: c.id, score: Math.min(1, c.maxScore) })).map((s) => (s.score < 1 ? { ...s, score: 1 } : s));
  const submit = await request('POST', `/public/company-evaluations/${rawToken}`, { token: undefined, body: { evaluationTemplateId: tplId, scores, comments: 'Submitted via magic link' } });
  assert('public POST submits evaluation (201)', submit.status === 201 && submit.body?.data?.status === 'SUBMITTED' && submit.body.data.scores.length === scores.length, JSON.stringify(submit.body).slice(0, 250));

  const reuse = await request('POST', `/public/company-evaluations/${rawToken}`, { token: undefined, body: { evaluationTemplateId: tplId, scores } });
  assert('token reuse rejected (410)', reuse.status === 410, JSON.stringify(reuse.body).slice(0, 150));

  const badTokenForm = await request('GET', `/public/company-evaluations/${'x'.repeat(43)}`, { token: undefined });
  assert('invalid token → 404', badTokenForm.status === 404);

  const gen3 = await request('POST', `/placements/${pid}/evaluation-tokens`, { token: hodToken, body: {} });
  assert('HOD can generate token for own-dept placement (201)', gen3.status === 201, JSON.stringify(gen3.body).slice(0, 150));
  const rawToken3 = gen3.body?.data?.token;
  if (rawToken3) {
    const form3 = await request('GET', `/public/company-evaluations/${rawToken3}`, { token: undefined });
    const wrongTpl = await request('POST', `/public/company-evaluations/${rawToken3}`, { token: undefined, body: { evaluationTemplateId: '00000000-0000-4000-8000-000000000000', scores: [] } });
    assert('mismatched template rejected (422)', wrongTpl.status === 422, JSON.stringify(wrongTpl.body).slice(0, 150));
    const bigScores = (form3.body?.data?.template?.criteria || []).map((c) => ({ criterionId: c.id, score: c.maxScore + 1 }));
    const badScores = await request('POST', `/public/company-evaluations/${rawToken3}`, { token: undefined, body: { evaluationTemplateId: form3.body?.data?.template?.id, scores: bigScores } });
    assert('score above max rejected (422)', badScores.status === 422, JSON.stringify(badScores.body).slice(0, 150));
    const okSubmit = await request('POST', `/public/company-evaluations/${rawToken3}`, { token: undefined, body: { evaluationTemplateId: form3.body?.data?.template?.id, scores: (form3.body?.data?.template?.criteria || []).map((c) => ({ criterionId: c.id, score: c.maxScore })) } });
    assert('valid token submission (201)', okSubmit.status === 201, JSON.stringify(okSubmit.body).slice(0, 200));
  }
}

async function runCleanup(pid) {
  const introspected = await prismaIntrospection(pid);
  try {
    await prisma.evaluationToken.deleteMany({ where: { placementId: { in: introspected.placements } } });
    await prisma.evaluationScore.deleteMany({ where: { evaluation: { placementId: { in: introspected.placements } } } });
    await prisma.evaluations.deleteMany({ where: { placementId: { in: introspected.placements } } });
    const letters = clean(cleanup.letters);
    await prisma.supportLetter.deleteMany({ where: { id: { in: letters } } });
    const requests = clean(cleanup.requests);
    await prisma.placementStatusHistory.deleteMany({ where: { placementId: { in: introspected.placements } } });
    await prisma.document.deleteMany({ where: { id: { in: clean(cleanup.documents) } } });
    await prisma.placement.deleteMany({ where: { id: { in: introspected.placements } } });
    await prisma.gradeConfiguration.deleteMany({ where: { id: { in: clean(cleanup.configs) } } });
    await prisma.placementRequest.deleteMany({ where: { id: { in: requests } } });
    await prisma.hodProfile.deleteMany({ where: { userId: { in: clean(cleanup.users) } } });
    await prisma.academicSupervisorProfile.deleteMany({ where: { userId: { in: clean(cleanup.users) } } });
    await prisma.companySupervisorProfile.deleteMany({ where: { userId: { in: clean(cleanup.users) } } });
    await prisma.studentProfile.deleteMany({ where: { userId: { in: clean(cleanup.users) } } });
    await prisma.auditLog.deleteMany({ where: { userId: { in: clean(cleanup.users) } } });
    await prisma.auditLog.deleteMany({ where: { action: { in: ['EVALUATION_TOKEN_CREATED', 'EVALUATION_TOKEN_USED'] }, entityType: 'EvaluationToken' } });
    await prisma.organization.deleteMany({ where: { id: { in: clean(cleanup.orgs) } } });
    await prisma.userRoleAssignment.deleteMany({ where: { userId: { in: clean(cleanup.users) } } });
    await prisma.user.deleteMany({ where: { id: { in: clean(cleanup.users) } } });
  } catch (e) { console.log('WARN cleanup:', e.message); }
}

async function prismaIntrospection(pid) {
  const places = clean(cleanup.placements).concat(pid ? [pid] : []);
  return { placements: places };
}

const before = listFiles();
main()
  .then(async () => {
    await runCleanup();
    await removeNewFiles(before);
    await prisma.$disconnect();
    console.log(`\n=== FIXATION SMOKE: ${passed} passed, ${failed} failed ===`);
    for (const f of failures) console.log(`  - ${f.label}  ${f.detail}`);
    process.exit(failed ? 1 : 0);
  })
  .catch((e) => { console.error('FATAL', e); process.exit(1); });