import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();

const whereName = {
  evaluationTemplate: { name: { contains: 'S13' } },
  organization: { name: { contains: 'S13-' } },
  user: { email: { contains: 's13-' } },
  userSec: { email: { contains: '-sec-' } },
};

const tpls = await p.evaluationTemplate.findMany({ where: whereName.evaluationTemplate, select: { id: true } });
const tplIds = tpls.map((t) => t.id);
if (tplIds.length) {
  const evals = await p.evaluations.findMany({ where: { evaluationTemplateId: { in: tplIds } }, select: { id: true } });
  console.log('S13 templates:', tplIds.length, 'referencing evaluations:', evals.length);
  if (evals.length) {
    await p.evaluationScore.deleteMany({ where: { evaluationId: { in: evals.map((e) => e.id) } } });
    await p.evaluations.deleteMany({ where: { id: { in: evals.map((e) => e.id) } } });
    console.log('deleted referencing evaluations');
  }
  const del = await p.evaluationTemplate.deleteMany({ where: { id: { in: tplIds } } });
  console.log('deleted S13 templates:', del.count);
} else {
  console.log('no S13 templates');
}

const orgs = await p.organization.findMany({ where: whereName.organization, select: { id: true } });
const orgIds = orgs.map((o) => o.id);
if (orgIds.length) {
  const placements = await p.placement.findMany({ where: { organizationId: { in: orgIds } }, select: { id: true, studentId: true, companySupervisorId: true } });
  const pIds = placements.map((x) => x.id);
  if (pIds.length) {
    await p.dailyActivity.deleteMany({ where: { placementId: { in: pIds } } });
    await p.weeklyReport.deleteMany({ where: { placementId: { in: pIds } } });
    await p.attendanceRecord.deleteMany({ where: { placementId: { in: pIds } } });
    await p.supervisionVisit.deleteMany({ where: { placementId: { in: pIds } } });
    await p.document.deleteMany({ where: { placementId: { in: pIds } } });
    await p.supportLetter.deleteMany({ where: { placementId: { in: pIds } } });
    await p.evaluationScore.deleteMany({ where: { evaluation: { placementId: { in: pIds } } } });
    await p.evaluations.deleteMany({ where: { placementId: { in: pIds } } });
    await p.defenseScore.deleteMany({ where: { placementId: { in: pIds } } });
    await p.supervisorAssignment.deleteMany({ where: { placementId: { in: pIds } } });
    await p.placementStatusHistory.deleteMany({ where: { placementId: { in: pIds } } });
    await p.finalResult.deleteMany({ where: { placementId: { in: pIds } } });
    await p.placement.deleteMany({ where: { id: { in: pIds } } });
  }
  await p.organizationContact.deleteMany({ where: { organizationId: { in: orgIds } } });
  await p.companySupervisorProfile.deleteMany({ where: { organizationId: { in: orgIds } } });
  await p.organization.deleteMany({ where: { id: { in: orgIds } } });
  console.log('deleted S13 organizations + related:', orgIds.length);
} else {
  console.log('no S13 organizations');
}

const users = await p.user.findMany({ where: { OR: [whereName.user, whereName.userSec] }, select: { id: true } });
const uIds = users.map((u) => u.id);
if (uIds.length) {
  const profs = await p.studentProfile.findMany({ where: { userId: { in: uIds } }, select: { id: true } });
  await p.placementRequest.deleteMany({ where: { studentId: { in: profs.map((x) => x.id) } } });
  await p.studentProfile.deleteMany({ where: { id: { in: profs.map((x) => x.id) } } });
  await p.academicSupervisorProfile.deleteMany({ where: { userId: { in: uIds } } });
  await p.companySupervisorProfile.deleteMany({ where: { userId: { in: uIds } } });
  await p.hodProfile.deleteMany({ where: { userId: { in: uIds } } });
  await p.userRoleAssignment.deleteMany({ where: { userId: { in: uIds } } });
  await p.auditLog.deleteMany({ where: { userId: { in: uIds } } });
  await p.user.deleteMany({ where: { id: { in: uIds } } });
  console.log('deleted S13/Sec test users:', uIds.length);
} else {
  console.log('no S13/Sec users');
}

await p.$disconnect();
console.log('done');