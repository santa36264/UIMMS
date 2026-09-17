import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';

/**
 * Analytics service (Master Fixation).
 *
 * Department-scoped HOD isolation is enforced server-side: a HOD only sees
 * data for their own department; a COORDINATOR may optionally filter by a
 * departmentId query param. No aggregate data leaks outside the actor's
 * authorized scope.
 *
 * Grade analytics read from the active GradeConfiguration (no hard-coded
 * pass threshold). If no configuration exists, grade stats are returned
 * without pass-rate, and all weights/count stats are treated as zero-data
 * rather than throwing.
 */

async function deptWhere(user, departmentId) {
  const prisma = getPrisma();
  const roles = user.roles || [];
  if (roles.includes('HOD')) {
    const hodProfile = await prisma.hodProfile.findUnique({
      where: { userId: user.id },
      select: { departmentId: true, isActive: true },
    });
    if (!hodProfile || !hodProfile.isActive) {
      throw new AppError('HOD profile not found or inactive', { status: 403, code: 'FORBIDDEN' });
    }
    return { departmentId: hodProfile.departmentId };
  }
  if (departmentId) return { departmentId };
  return {};
}

export async function placementSummary({ user, departmentId }) {
  const prisma = getPrisma();
  const where = await deptWhere(user, departmentId);

  const [total, byStatus, dates] = await Promise.all([
    prisma.placement.count({ where }),
    prisma.placement.groupBy({ by: ['status'], where, _count: { id: true } }),
    prisma.placement.findMany({ where, select: { startDate: true, expectedEndDate: true } }),
  ]);

  const counts = {};
  for (const row of byStatus) counts[row.status] = row._count.id;

  const durations = dates
    .filter((d) => d.startDate && d.expectedEndDate)
    .map((d) => Math.round((d.expectedEndDate - d.startDate) / 86400000));

  return {
    total,
    active: counts.ACTIVE || 0,
    completed: counts.COMPLETED || 0,
    pendingReview: counts.UNDER_REVIEW || 0,
    byStatus: counts,
    avgDurationDays: durations.length
      ? Number((durations.reduce((a, b) => a + b, 0) / durations.length).toFixed(2))
      : 0,
  };
}

export async function organizationsSummary({ user, departmentId }) {
  const prisma = getPrisma();
  const where = await deptWhere(user, departmentId);

  const rows = await prisma.organization.findMany({
    where: { placements: { some: where } },
    select: { id: true, name: true, city: true, _count: { select: { placements: true } } },
    orderBy: { placements: { _count: 'desc' } },
    take: 20,
  });
  return rows.map(({ _count, ...org }) => ({ ...org, placementCount: _count.placements }));
}

export async function supervisorsSummary({ user, departmentId }) {
  const prisma = getPrisma();
  const where = await deptWhere(user, departmentId);

  const company = await prisma.companySupervisorProfile.findMany({
    where: { placements: { some: where }, isActive: true },
    select: {
      id: true,
      user: { select: { id: true, firstName: true, lastName: true } },
      organization: { select: { id: true, name: true } },
      _count: { select: { placements: true } },
    },
    orderBy: { placements: { _count: 'desc' } },
    take: 20,
  });

  const academic = await prisma.academicSupervisorProfile.findMany({
    where: { supervisorAssignments: { some: { placement: where, status: 'APPROVED' } }, isActive: true },
    select: {
      id: true,
      user: { select: { id: true, firstName: true, lastName: true } },
      department: { select: { id: true, name: true } },
      _count: { select: { supervisorAssignments: { where: { status: 'APPROVED' } } } },
    },
    orderBy: { supervisorAssignments: { _count: 'desc' } },
    take: 20,
  });

  return {
    company: company.map(({ _count, ...p }) => ({ ...p, placementCount: _count.placements })),
    academic: academic.map(({ _count, ...p }) => ({ ...p, assignmentCount: _count.supervisorAssignments })),
  };
}

export async function departmentsSummary() {
  const prisma = getPrisma();
  const rows = await prisma.department.findMany({
    where: { isActive: true },
    select: { id: true, name: true, code: true, _count: { select: { placements: true, students: true } } },
    orderBy: { placements: { _count: 'desc' } },
  });
  return rows.map(({ _count, ...d }) => ({
    ...d,
    placementCount: _count.placements,
    studentCount: _count.students,
  }));
}

export async function completionSummary({ user, departmentId }) {
  const prisma = getPrisma();
  const where = await deptWhere(user, departmentId);
  const [total, completed, active] = await Promise.all([
    prisma.placement.count({ where }),
    prisma.placement.count({ where: { ...where, status: 'COMPLETED' } }),
    prisma.placement.count({ where: { ...where, status: 'ACTIVE' } }),
  ]);
  return {
    total,
    active,
    completed,
    completionRate: total > 0 ? Number(((completed / total) * 100).toFixed(2)) : 0,
  };
}

export async function gradeSummary({ user, departmentId }) {
  const prisma = getPrisma();
  const where = await deptWhere(user, departmentId);

  const rows = await prisma.finalResult.findMany({
    where: { placement: where },
    select: { finalScore: true, grade: true, status: true },
  });

  const scores = rows.filter((r) => r.finalScore !== null).map((r) => r.finalScore);
  const avg = scores.length ? Number((scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2)) : 0;
  const min = scores.length ? Number(Math.min(...scores).toFixed(2)) : 0;
  const max = scores.length ? Number(Math.max(...scores).toFixed(2)) : 0;

  let passRate = null;
  const config = await prisma.gradeConfiguration.findFirst({ where: { isActive: true } });
  if (config && scores.length) {
    const passed = scores.filter((s) => s >= config.minimumPassScore).length;
    passRate = Number(((passed / scores.length) * 100).toFixed(2));
  }

  return { total: rows.length, average: avg, min, max, passRate };
}

export default { placementSummary, organizationsSummary, supervisorsSummary, departmentsSummary, completionSummary, gradeSummary };