import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

// ─── Default password for every seeded user ───────────────────────────────────
// Change this before deploying to any real environment.
const DEFAULT_PASSWORD = 'Password123!';

async function main() {
  console.log('Seeding UIMMS database...');

  // ── Hash the shared default password once ──────────────────────────────────
  const passwordHash = await argon2.hash(DEFAULT_PASSWORD, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
  });

  // ── Roles ───────────────────────────────────────────────────────────────────
  const roles = await Promise.all(
    ['STUDENT', 'COMPANY_SUPERVISOR', 'ACADEMIC_SUPERVISOR', 'COORDINATOR', 'HOD'].map((role) =>
      prisma.role.upsert({
        where: { role },
        update: {},
        create: { role },
      })
    )
  );
  console.log(`  Roles: ${roles.map((r) => r.role).join(', ')}`);

  // ── Academic Year ───────────────────────────────────────────────────────────
  const academicYear = await prisma.academicYear.upsert({
    where: { name: '2025/2026' },
    update: {},
    create: {
      name: '2025/2026',
      startDate: new Date('2025-09-01'),
      endDate: new Date('2026-06-30'),
      isActive: true,
    },
  });
  console.log(`  Academic Year: ${academicYear.name}`);

  // ── Semesters ───────────────────────────────────────────────────────────────
  const existingSemesters = await prisma.semester.findMany({
    where: { academicYearId: academicYear.id },
  });

  let fallSemester = existingSemesters.find((s) => s.name === 'Fall Semester');
  if (!fallSemester) {
    fallSemester = await prisma.semester.create({
      data: {
        name: 'Fall Semester',
        academicYearId: academicYear.id,
        startDate: new Date('2025-09-01'),
        endDate: new Date('2026-01-31'),
        isActive: true,
      },
    });
  }

  let springSemester = existingSemesters.find((s) => s.name === 'Spring Semester');
  if (!springSemester) {
    springSemester = await prisma.semester.create({
      data: {
        name: 'Spring Semester',
        academicYearId: academicYear.id,
        startDate: new Date('2026-02-01'),
        endDate: new Date('2026-06-30'),
        isActive: true,
      },
    });
  }
  console.log(`  Semesters: ${fallSemester.name}, ${springSemester.name}`);

  // ── Departments ─────────────────────────────────────────────────────────────
  const departments = await Promise.all(
    [
      { name: 'Computer Engineering',  code: 'CE', description: 'Computer Engineering Department' },
      { name: 'Software Engineering',  code: 'SE', description: 'Software Engineering Department' },
      { name: 'Information Systems',   code: 'IS', description: 'Information Systems Department' },
    ].map((dept) =>
      prisma.department.upsert({
        where: { code: dept.code },
        update: {},
        create: dept,
      })
    )
  );
  console.log(`  Departments: ${departments.map((d) => d.name).join(', ')}`);

  const ceDept = departments.find((d) => d.code === 'CE');
  const seDept = departments.find((d) => d.code === 'SE');

  // ── Sample Organization ─────────────────────────────────────────────────────
  const organization = await prisma.organization.upsert({
    where: { id: '00000000-0000-0000-0000-000000000001' },
    update: {},
    create: {
      id: '00000000-0000-0000-0000-000000000001',
      name: 'Sample Tech Company',
      organizationType: 'COMPANY',
      industry: 'Information Technology',
      city: 'Istanbul',
      country: 'Turkey',
      isVerified: true,
      isActive: true,
    },
  });
  console.log(`  Organization: ${organization.name}`);

  // ── Grade Configuration ─────────────────────────────────────────────────────
  const existingGradeConfig = await prisma.gradeConfiguration.findFirst({
    where: { isActive: true },
  });
  let gradeConfig = existingGradeConfig;
  if (!gradeConfig) {
    gradeConfig = await prisma.gradeConfiguration.create({
      data: {
        name: 'Default 2025/2026',
        companyWeight: 0.4,
        academicWeight: 0.2,
        defenseWeight: 0.4,
        minimumPassScore: 60.0,
        isActive: true,
        effectiveFrom: new Date('2025-09-01'),
        effectiveTo: new Date('2026-06-30'),
      },
    });
  }
  console.log(`  Grade Configuration: ${gradeConfig.name}`);

  // ── Evaluation Templates ────────────────────────────────────────────────────
  const companyTemplate = await findOrCreateTemplate('Company Evaluation Template', 'COMPANY', [
    { name: 'Technical Skills',  description: 'Demonstrated technical competency',        maxScore: 25 },
    { name: 'Communication',     description: 'Communication and teamwork',                maxScore: 25 },
    { name: 'Problem Solving',   description: 'Analytical and problem-solving abilities',  maxScore: 25 },
    { name: 'Professionalism',   description: 'Work ethic and professional behavior',      maxScore: 25 },
  ]);
  const academicTemplate = await findOrCreateTemplate('Academic Evaluation Template', 'ACADEMIC', [
    { name: 'Report Quality',         description: 'Quality of internship report',                   maxScore: 30 },
    { name: 'Learning Outcomes',      description: 'Demonstrated learning and growth',               maxScore: 30 },
    { name: 'Supervision Engagement', description: 'Engagement during supervision meetings',         maxScore: 20 },
    { name: 'Overall Performance',    description: 'Overall academic performance during internship', maxScore: 20 },
  ]);
  console.log(`  Evaluation Templates: ${companyTemplate.name}, ${academicTemplate.name}`);

  // ════════════════════════════════════════════════════════════════════════════
  // SEEDED USERS  (one per role — all share the same default password)
  // ════════════════════════════════════════════════════════════════════════════
  console.log('\n  Seeding users...');

  // Helper: upsert a base User + role assignment
  async function upsertUser({ email, firstName, lastName, role }) {
    const user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: {
        firstName,
        lastName,
        email,
        passwordHash,
        isActive: true,
        // Seed accounts are pre-set passwords, so they are NOT forced to change
        // their password on first login (mustChangePassword = false).
        passwordChangedAt: new Date(),
        roleAssignments: {
          create: { role: { connect: { role } } },
        },
      },
    });
    return user;
  }

  // ── 1. Coordinator ──────────────────────────────────────────────────────────
  const coordinator = await upsertUser({
    email:     'coordinator@uimms.edu',
    firstName: 'Ayse',
    lastName:  'Coordinator',
    role:      'COORDINATOR',
  });
  console.log(`    COORDINATOR  → ${coordinator.email}`);

  // ── 2. HOD ──────────────────────────────────────────────────────────────────
  const hod = await upsertUser({
    email:     'hod@uimms.edu',
    firstName: 'Mehmet',
    lastName:  'Hod',
    role:      'HOD',
  });
  // HOD needs a HodProfile linked to a department
  await prisma.hodProfile.upsert({
    where: { userId: hod.id },
    update: {},
    create: { userId: hod.id, departmentId: ceDept.id, isActive: true },
  });
  console.log(`    HOD          → ${hod.email}`);

  // ── 3. Academic Supervisor ──────────────────────────────────────────────────
  const academicSupervisor = await upsertUser({
    email:     'academic.supervisor@uimms.edu',
    firstName: 'Fatma',
    lastName:  'Supervisor',
    role:      'ACADEMIC_SUPERVISOR',
  });
  await prisma.academicSupervisorProfile.upsert({
    where: { userId: academicSupervisor.id },
    update: {},
    create: {
      userId:         academicSupervisor.id,
      departmentId:   ceDept.id,
      specialization: 'Software Engineering',
      isActive:       true,
    },
  });
  console.log(`    ACADEMIC_SUP → ${academicSupervisor.email}`);

  // ── 4. Company Supervisor ───────────────────────────────────────────────────
  const companySupervisor = await upsertUser({
    email:     'company.supervisor@uimms.edu',
    firstName: 'Ali',
    lastName:  'CompSupervisor',
    role:      'COMPANY_SUPERVISOR',
  });
  await prisma.companySupervisorProfile.upsert({
    where: { userId: companySupervisor.id },
    update: {},
    create: {
      userId:         companySupervisor.id,
      organizationId: organization.id,
      jobTitle:       'Senior Engineer',
      isPrimary:      true,
      isActive:       true,
    },
  });
  console.log(`    COMPANY_SUP  → ${companySupervisor.email}`);

  // ── 5. Student ──────────────────────────────────────────────────────────────
  const student = await upsertUser({
    email:     'student@uimms.edu',
    firstName: 'Zeynep',
    lastName:  'Student',
    role:      'STUDENT',
  });
  await prisma.studentProfile.upsert({
    where: { userId: student.id },
    update: {},
    create: {
      userId:        student.id,
      studentId:     'STU-0001',
      departmentId:  seDept.id,
      programName:   'Software Engineering',
      academicLevel: 'YEAR_3',
    },
  });
  console.log(`    STUDENT      → ${student.email}`);

  // ── Summary ─────────────────────────────────────────────────────────────────
  console.log('\n  ┌──────────────────────────────────────────────────┬─────────────────┐');
  console.log('  │ Email                                            │ Password        │');
  console.log('  ├──────────────────────────────────────────────────┼─────────────────┤');
  console.log(`  │ coordinator@uimms.edu                            │ ${DEFAULT_PASSWORD}   │`);
  console.log(`  │ hod@uimms.edu                                    │ ${DEFAULT_PASSWORD}   │`);
  console.log(`  │ academic.supervisor@uimms.edu                    │ ${DEFAULT_PASSWORD}   │`);
  console.log(`  │ company.supervisor@uimms.edu                     │ ${DEFAULT_PASSWORD}   │`);
  console.log(`  │ student@uimms.edu                                │ ${DEFAULT_PASSWORD}   │`);
  console.log('  └──────────────────────────────────────────────────┴─────────────────┘');

  console.log('\nSeed completed successfully.');
}

async function findOrCreateTemplate(name, evaluationType, criteria) {
  const existing = await prisma.evaluationTemplate.findFirst({
    where: { name, evaluationType },
  });
  if (existing) return existing;

  return prisma.evaluationTemplate.create({
    data: {
      name,
      description: `Default template for ${evaluationType.toLowerCase()} evaluation`,
      evaluationType,
      totalPoints: 100,
      isActive: true,
      criteria: {
        create: criteria.map((c, index) => ({
          name: c.name,
          description: c.description,
          maxScore: c.maxScore,
          weight: 1.0,
          displayOrder: index + 1,
          isRequired: true,
        })),
      },
    },
  });
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
