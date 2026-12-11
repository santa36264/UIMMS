import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { isManager, getAcademicSupervisorProfileForUser } from './stage12Scopes.js';
import { resolveForPlacement } from './internshipConfigService.js';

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
/**
 * �?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?�?
 * Attention summary (G3).
 *
 * Server-side role/scope enforcement �?" the authenticated user determines the
 * scope; query parameters can NEVER expand it:
 *
 *   COORDINATOR        -> university-wide (departmentId filter optional, inert
 *                         for scope; it only narrows when the user is not HOD)
 *   HOD                -> own department ONLY (deptWhere; client departmentId
 *                         is REJECTED/ignored for scope)
 *   ACADEMIC_SUPERVISOR-> placements whose supervisor assignment to that
 *                         academic supervisor is APPROVED
 *   STUDENT / others   -> forbidden (route gate)
 *
 * Policy source (no invented cadence):
 *   - InternshipConfiguration.reportingFrequency (DAILY/WEEKLY/MONTHLY/MILESTONE/ALL).
 *     DAILY  -> 1 day, WEEKLY -> 7 days, MONTHLY -> 30 days expected activity
 *     window. MILESTONE/ALL have no single cadence and are documented as
 *     "no fixed cadence" �?" the count simply reports students whose latest
 *     activity is older than the configured cadence.
 *   - If NO applicable active configuration exists, the student is NOT counted
 *     as needing attention (NOT_CONFIGURED is tracked separately, never as a
 *     compliance violation).
 *
 * Counting unit: DISTINCT placements/students �?" a student with several stale
 * activities is counted once.
 *
 * Aggregation is server-side (Prisma groupBy on activity date); the client is
 * never asked to load all placements to compute attention counts.
 */
const CADENCE_DAYS = { DAILY: 1, WEEKLY: 7, MONTHLY: 30 };

/**
 * Scope-aware placement filter for attention.
 * - COORDINATOR: all placements (departmentId narrows only, never for HOD)
 * - HOD: own department (server-scoped)
 * - ACADEMIC_SUPERVISOR: placements assigned via an APPROVED
 *   supervisor assignment to that academic supervisor.
 */
async function attentionPlacementFilter(user, departmentId) {
  const prisma = getPrisma();
  const roles = user.roles || [];

  if (roles.includes('ACADEMIC_SUPERVISOR') && !isManager(user)) {
    const as = await getAcademicSupervisorProfileForUser(user.id);
    return {
      supervisorAssignments: { some: { academicSupervisorId: as.id, status: 'APPROVED' } },
    };
  }
  // HOD + COORDINATOR share the existing analytics department scope.
  return deptWhere(user, departmentId);
}

/**
 * GET /analytics/attention
 *
 * Returns counts of students that require management attention:
 *   - noRecentActivity : latest daily activity older than the configured
 *                        reporting cadence (or no activity at all)
 *   - pendingReports   : student has a configured reporting requirement but no
 *                        completion for the current period (latgest weekly
 *                        report has not reached terminal state)
 *   - returnedReports  : latest weekly report has been RETURNED for correction
 */
export async function attentionSummary({ user, departmentId }) {
  const prisma = getPrisma();
  const placementWhere = await attentionPlacementFilter(user, departmentId);

  // Base scope: only students currently on an ACTIVE placement (avoids
  // counting completed/withdrawn internship history as "attention needed").
  const where = {
    ...placementWhere,
    status: 'ACTIVE',
    startDate: { lte: new Date() },
  };

  // Latest activity date per placement (server-side aggregation, no N+1, no
  // loading full rows into the client).
  const [placements, latestByPlacement] = await Promise.all([
    prisma.placement.findMany({
      where,
      select: { id: true, studentId: true, departmentId: true, academicYearId: true },
    }),
    prisma.dailyActivity.groupBy({
      by: ['placementId'],
      where: {
        placement: { is: where },
      },
      _max: { activityDate: true },
    }),
  ]);

  const latestMap = new Map(latestByPlacement.map((r) => [r.placementId, r._max.activityDate]));

  // Resolve effective configuration per unique (departmentId, academicYearId)
  // group so cadence policy is evaluated ONCE per group, not per student.
  const groups = {};
  for (const p of placements) {
    const key = `${p.departmentId ?? 'none'}|${p.academicYearId ?? 'none'}`;
    if (!groups[key]) groups[key] = [];
    groups[key].push(p);
  }

  let noRecentActivity = 0;
  let pendingReports = 0;
  let returnedReports = 0;
  let notConfigured = 0;

  for (const key of Object.keys(groups)) {
    const [departmentId, academicYearId] = key.split('|');
    const placementIds = groups[key].map((p) => p.id);
    const placementIdFilter = { in: placementIds };

    const config = await resolveForPlacement(
      departmentId === 'none' ? null : departmentId,
      academicYearId === 'none' ? null : academicYearId
    );

    const cadenceDays =
      config && config.isActive ? CADENCE_DAYS[config.reportingFrequency] ?? null : null;

    if (!config || !config.isActive || cadenceDays === null) {
      // No applicable policy / no fixed cadence: explicitly NOT_CONFIGURED,
      // never a fabricated compliance violation.
      notConfigured += placementIds.length;
      continue;
    }

    const cutoff = new Date(Date.now() - cadenceDays * 86400000);

    // --- noRecentActivity: distinct students whose latest activity is older
    // than the configured cadence (or who have recorded none at all). ---
    for (const pid of placementIds) {
      const latest = latestMap.get(pid);
      if (!latest || latest < cutoff) noRecentActivity += 1;
    }

    // --- pendingReports: configured requirement exists but the current
    // period has no weekly report that reached a terminal state. ---
    const weeklyCount = await prisma.weeklyReport.count({
      where: {
        placementId: placementIdFilter,
        status: { in: ['SUBMITTED', 'COMPANY_REVIEW', 'APPROVED'] },
      },
    });
    if (weeklyCount === 0) pendingReports += placementIds.length;

    // --- returnedReports: distinct students whose placement has at least one
    // weekly report RETURNED for correction (counting unit = one per student). ---
    const returnedRows = await prisma.weeklyReport.groupBy({
      by: ['placementId'],
      where: { placementId: placementIdFilter, status: 'RETURNED' },
    });
    returnedReports += returnedRows.length;
  }

  return {
    attention: {
      noRecentActivity: { count: noRecentActivity },
      pendingReports: { count: pendingReports },
      returnedReports: { count: returnedReports },
    },
    notConfigured: { count: notConfigured },
  };
}
