import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

// 1. Fix internship config - remove effectiveTo so it never expires
const config = await prisma.internshipConfiguration.updateMany({
  where: { id: '00000000-0000-0000-0000-000000000010' },
  data: { effectiveTo: null },
});
console.log(`Updated internship config effectiveTo=null: ${config.count} row(s)`);

// 2. Fix placement dates - move to current/future dates (today is Nov 21 2026)
const placement = await prisma.placement.updateMany({
  where: { id: 'beabce45-cd57-4062-b994-4f9372c51dc7' },
  data: {
    startDate:       new Date('2026-09-15'),
    expectedEndDate: new Date('2027-01-15'),
    approvedAt:      new Date('2026-09-10'),
  },
});
console.log(`Updated placement dates: ${placement.count} row(s)`);

// 3. Verify config is now resolved
const configs = await prisma.internshipConfiguration.findMany({
  where: { isActive: true, effectiveFrom: { lte: new Date() } },
});
const now = new Date();
const valid = configs.filter(c => !c.effectiveTo || c.effectiveTo >= now);
console.log(`\nActive+valid configs now: ${valid.length}`);
for (const c of valid) {
  console.log(`  - ${c.name} dept=${c.departmentId ?? 'global'} year=${c.academicYearId ?? 'global'} effectiveTo=${c.effectiveTo ?? 'never'}`);
}

// 4. Verify placement dates
const p = await prisma.placement.findUnique({
  where: { id: 'beabce45-cd57-4062-b994-4f9372c51dc7' },
  select: { startDate: true, expectedEndDate: true, status: true },
});
console.log(`\nPlacement: start=${p.startDate.toISOString().slice(0,10)} end=${p.expectedEndDate.toISOString().slice(0,10)} status=${p.status}`);

await prisma.$disconnect();
