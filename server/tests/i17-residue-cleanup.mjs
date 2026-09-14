import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const users = await prisma.user.findMany({
    where: { email: { contains: '-i17-' } },
    select: { id: true, email: true, roleAssignments: { select: { id: true } } },
  });
  console.log(`Found ${users.length} I17 residue user(s):`);
  for (const u of users) console.log(`  ${u.email}`);
  if (!users.length) return;

  const ids = users.map((u) => u.id);
  const students = await prisma.user.findMany({
    where: { email: { contains: 'stud-i17-' }, id: { in: ids } },
    select: { id: true },
  });
  await prisma.studentProfile.deleteMany({ where: { userId: { in: ids } } });
  await prisma.hodProfile.deleteMany({ where: { userId: { in: ids } } });
  await prisma.academicSupervisorProfile.deleteMany({ where: { userId: { in: ids } } });
  await prisma.companySupervisorProfile.deleteMany({ where: { userId: { in: ids } } });
  await prisma.auditLog.deleteMany({ where: { userId: { in: ids } } });
  await prisma.userRoleAssignment.deleteMany({ where: { userId: { in: ids } } });

  const orgs = await prisma.organization.findMany({
    where: { name: { contains: 'I17-Org-' } },
    select: { id: true },
  });
  if (orgs.length) {
    await prisma.organization.deleteMany({ where: { id: { in: orgs.map((o) => o.id) } } });
    console.log(`Deleted ${orgs.length} residue organization(s)`);
  }

  await prisma.user.deleteMany({ where: { id: { in: ids } } });
  console.log('Residue users deleted.');
}

main().finally(() => prisma.$disconnect());