import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import {
  getStudentProfileForUser,
  assertStudentOwnPlacement,
  getCompanySupervisorProfileForUser,
  assertCompanySupervisorPlacementScope,
  getAcademicSupervisorProfileForUser,
  assertAcademicSupervisorPlacementScope,
  getHodProfileForUser,
  isManager,
  loadPlacement,
} from './stage12Scopes.js';

/**
 * Internship Progress Summary service — Stage 12.
 *
 * Returns aggregate counts for a placement. Progress percentage is only
 * calculated when the placement has confirmed start and expected end dates;
 * no fixed internship duration is assumed.
 */

export async function getProgress(placementId, user) {
  const prisma = getPrisma();

  // ── Authorization ──────────────────────────────────────────────────────────
  const placement = await loadPlacement(placementId);
  if (!placement) throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });

  if (user.roles.includes('STUDENT')) {
    const sp = await getStudentProfileForUser(user.id);
    if (placement.studentId !== sp.id) throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  } else if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    const cs = await getCompanySupervisorProfileForUser(user.id);
    await assertCompanySupervisorPlacementScope(placementId, cs.organizationId, false);
  } else if (user.roles.includes('ACADEMIC_SUPERVISOR') && !isManager(user)) {
    const as = await getAcademicSupervisorProfileForUser(user.id);
    await assertAcademicSupervisorPlacementScope(placementId, as.id, false);
  } else if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
    const hod = await getHodProfileForUser(user);
    if (placement.departmentId !== hod.departmentId) {
      throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
    }
  }
  // COORDINATOR: no extra restriction

  // ── Aggregate counts ───────────────────────────────────────────────────────
  const [
    totalActivities,
    draftActivities,
    submittedActivities,
    totalReports,
    draftReports,
    submittedReports,
    approvedReports,
    returnedReports,
    totalAttendance,
    presentCount,
    absentCount,
    lateCount,
    excusedCount,
    totalVisits,
    latestActivity,
    latestReport,
    assignment,
  ] = await Promise.all([
    prisma.dailyActivity.count({ where: { placementId } }),
    prisma.dailyActivity.count({ where: { placementId, status: 'DRAFT' } }),
    prisma.dailyActivity.count({ where: { placementId, status: 'SUBMITTED' } }),
    prisma.weeklyReport.count({ where: { placementId } }),
    prisma.weeklyReport.count({ where: { placementId, status: 'DRAFT' } }),
    prisma.weeklyReport.count({ where: { placementId, status: 'SUBMITTED' } }),
    prisma.weeklyReport.count({ where: { placementId, status: 'APPROVED' } }),
    prisma.weeklyReport.count({ where: { placementId, status: 'RETURNED' } }),
    prisma.attendanceRecord.count({ where: { placementId } }),
    prisma.attendanceRecord.count({ where: { placementId, status: 'PRESENT' } }),
    prisma.attendanceRecord.count({ where: { placementId, status: 'ABSENT' } }),
    prisma.attendanceRecord.count({ where: { placementId, status: 'LATE' } }),
    prisma.attendanceRecord.count({ where: { placementId, status: 'EXCUSED' } }),
    prisma.supervisionVisit.count({ where: { placementId } }),
    prisma.dailyActivity.findFirst({
      where: { placementId },
      orderBy: { activityDate: 'desc' },
      select: { activityDate: true, status: true },
    }),
    prisma.weeklyReport.findFirst({
      where: { placementId },
      orderBy: { weekNumber: 'desc' },
      select: { weekNumber: true, status: true, submittedAt: true },
    }),
    prisma.supervisorAssignment.findFirst({
      where: { placementId, status: 'APPROVED' },
      select: {
        id: true,
        approvedAt: true,
        academicSupervisor: {
          select: {
            id: true,
            specialization: true,
            user: { select: { id: true, firstName: true, lastName: true } },
          },
        },
      },
    }),
  ]);

  // ── Duration progress (only if authoritative dates are available) ──────────
  let durationProgress = null;
  if (placement.startDate && placement.expectedEndDate) {
    const start = new Date(placement.startDate).getTime();
    const end = new Date(placement.expectedEndDate).getTime();
    const now = Date.now();
    const total = end - start;
    if (total > 0) {
      const elapsed = Math.min(Math.max(now - start, 0), total);
      durationProgress = {
        startDate: placement.startDate,
        expectedEndDate: placement.expectedEndDate,
        elapsedDays: Math.floor(elapsed / 86400000),
        totalDays: Math.floor(total / 86400000),
        percentComplete: Math.round((elapsed / total) * 100),
      };
    }
  }

  return {
    placementId,
    placementStatus: placement.status,
    durationProgress,
    dailyActivities: {
      total: totalActivities,
      draft: draftActivities,
      submitted: submittedActivities,
      latestDate: latestActivity?.activityDate ?? null,
    },
    weeklyReports: {
      total: totalReports,
      draft: draftReports,
      submitted: submittedReports,
      approved: approvedReports,
      returned: returnedReports,
      latestWeek: latestReport?.weekNumber ?? null,
      latestStatus: latestReport?.status ?? null,
    },
    attendance: {
      total: totalAttendance,
      present: presentCount,
      absent: absentCount,
      late: lateCount,
      excused: excusedCount,
    },
    supervisionVisits: {
      total: totalVisits,
    },
    academicSupervisor: assignment
      ? {
          profileId: assignment.academicSupervisor.id,
          name: `${assignment.academicSupervisor.user.firstName} ${assignment.academicSupervisor.user.lastName}`,
          specialization: assignment.academicSupervisor.specialization,
          assignedAt: assignment.approvedAt,
        }
      : null,
  };
}

export default { getProgress };
