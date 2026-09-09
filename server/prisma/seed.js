import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding UIMMS database...');

  // --- Roles ---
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

  // --- Academic Year ---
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

  // --- Semesters (only create if they do not exist for this academic year) ---
  const existingSemesters = await prisma.semester.findMany({
    where: { academicYearId: academicYear.id },
  });
  const semesterNames = new Set(existingSemesters.map((s) => s.name));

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

  // --- Departments ---
  const departments = await Promise.all(
    [
      { name: 'Computer Engineering', code: 'CE', description: 'Computer Engineering Department' },
      { name: 'Software Engineering', code: 'SE', description: 'Software Engineering Department' },
      { name: 'Information Systems', code: 'IS', description: 'Information Systems Department' },
    ].map((dept) =>
      prisma.department.upsert({
        where: { code: dept.code },
        update: {},
        create: dept,
      })
    )
  );
  console.log(`  Departments: ${departments.map((d) => d.name).join(', ')}`);

  // --- Sample Organization ---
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

  // --- Grade Configuration (only if none active exists) ---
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

  // --- Evaluation Templates (only create if they do not exist) ---
  const companyTemplate = await findOrCreateTemplate(
    'Company Evaluation Template',
    'COMPANY',
    [
      { name: 'Technical Skills', description: 'Demonstrated technical competency', maxScore: 25 },
      { name: 'Communication', description: 'Communication and teamwork', maxScore: 25 },
      { name: 'Problem Solving', description: 'Analytical and problem-solving abilities', maxScore: 25 },
      { name: 'Professionalism', description: 'Work ethic and professional behavior', maxScore: 25 },
    ]
  );
  const academicTemplate = await findOrCreateTemplate(
    'Academic Evaluation Template',
    'ACADEMIC',
    [
      { name: 'Report Quality', description: 'Quality of internship report', maxScore: 30 },
      { name: 'Learning Outcomes', description: 'Demonstrated learning and growth', maxScore: 30 },
      { name: 'Supervision Engagement', description: 'Engagement during supervision meetings', maxScore: 20 },
      { name: 'Overall Performance', description: 'Overall academic performance during internship', maxScore: 20 },
    ]
  );
  console.log(`  Evaluation Templates: ${companyTemplate.name}, ${academicTemplate.name}`);

  console.log('Seed completed successfully.');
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