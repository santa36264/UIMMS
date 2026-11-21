import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

console.log('\n=== Dashboard Debug ===\n');

// 1. Check placement with all needed relations
const placements = await prisma.placement.findMany({
  include: {
    student: { include: { user: { select: { email: true, firstName: true } } } },
    organization: { select: { name: true } },
    companySupervisor: { select: { id: true, isActive: true } },
    academicYear: { select: { name: true } },
    department: { select: { name: true } },
    supervisorAssignments: {
      select: { id: true, status: true, academicSupervisorId: true },
    },
  },
});

console.log(`Placements: ${placements.length}`);
for (const p of placements) {
  console.log(`  - [${p.status}] ${p.student?.user?.email} @ ${p.organization?.name}`);
  console.log(`    studentId: ${p.studentId}`);
  console.log(`    departmentId: ${p.departmentId}`);
  console.log(`    academicYearId: ${p.academicYearId}`);
  console.log(`    companySupervisorId: ${p.companySupervisorId}`);
  console.log(`    assignments: ${JSON.stringify(p.supervisorAssignments)}`);
}

// 2. Check internship configs
const configs = await prisma.internshipConfiguration.findMany();
console.log(`\nInternshipConfigurations: ${configs.length}`);
for (const c of configs) {
  console.log(`  - [${c.isActive ? 'ACTIVE' : 'INACTIVE'}] ${c.name} dept=${c.departmentId ?? 'global'} year=${c.academicYearId ?? 'global'}`);
}

// 3. Check student profile matches placement
const studentProfile = await prisma.studentProfile.findFirst({
  where: { user: { email: 'student@uimms.edu' } },
  select: { id: true, userId: true, departmentId: true },
});
console.log(`\nStudentProfile: ${JSON.stringify(studentProfile)}`);

// 4. Check weekly/progress reports
const weeklyCount = await prisma.weeklyReport.count();
const dailyCount = await prisma.dailyActivity.count();
console.log(`\nWeeklyReports: ${weeklyCount}`);
console.log(`DailyActivities: ${dailyCount}`);

// 5. Check supervisor assignments
const assignments = await prisma.supervisorAssignment.findMany({
  select: { id: true, status: true, placementId: true, academicSupervisorId: true },
});
console.log(`\nSupervisorAssignments: ${assignments.length}`);
for (const a of assignments) {
  console.log(`  - [${a.status}] placement=${a.placementId} supervisor=${a.academicSupervisorId}`);
}

// 6. Check internship progress model (if it exists)
try {
  const progressCount = await prisma.internshipProgress.count();
  console.log(`\nInternshipProgress records: ${progressCount}`);
} catch (e) {
  console.log(`\nInternshipProgress model: NOT IN SCHEMA`);
}

await prisma.$disconnect();
