import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import {
  getStudentProfileForUser,
  assertStudentOwnPlacement,
  getAcademicSupervisorProfileForUser,
  assertAcademicSupervisorPlacementScope,
  getCompanySupervisorProfileForUser,
  assertCompanySupervisorPlacementScope,
  getHodProfileForUser,
  isManager,
  loadPlacement,
} from './stage12Scopes.js';
import {
  notifyProgressReportSubmitted,
  notifyProgressReportApproved,
  notifyProgressReportReturned,
} from './notificationService.js';

/**
 * Progress Report service (Phase F — Monthly / Milestone reports).
 *
 * Covers Appendix V (Monthly internship report) and any configured milestone.
 * Status flow: DRAFT → SUBMITTED → REVIEWED → APPROVED / RETURNED
 *
 * Security:
 *  - STUDENT creates/edits own DRAFT reports for own placement.
 *  - ACADEMIC_SUPERVISOR reviews/approves/returns for assigned placements.
 *  - COORDINATOR/HOD have read + administrative access (HOD: dept-scoped).
 *  - COMPANY_SUPERVISOR: read-only for authorized placements (mentor sign-off path).
 */

const ALLOWED_SORT = ['periodStartDate', 'monthNumber', 'status', 'createdAt'];

// ─── List ─────────────────────────────────────────────────────────────────────

export async function list(user, query = {}) {
  const prisma = getPrisma();
  const { placementId, page = 1, limit = 20, status, reportType, sortBy = 'periodStartDate', sortOrder = 'asc' } = query;

  let where = {};
  if (placementId) where.placementId = placementId;
  if (status) where.status = status;
  if (reportType) where.reportType = reportType;

  // Scope based on caller role
  let adviserScope = false;
  if (user.roles.includes('STUDENT')) {
    const sp = await getStudentProfileForUser(user.id);
    where.placement = { studentId: sp.id };
    if (placementId) await assertStudentOwnPlacement(placementId, sp.id, false);
  } else if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    const cs = await getCompanySupervisorProfileForUser(user.id);
    adviserScope = true;
    if (placementId) {
      await assertCompanySupervisorPlacementScope(placementId, cs.organizationId, false);
    } else {
      where.placement = { organizationId: cs.organizationId };
    }
  } else if (user.roles.includes('ACADEMIC_SUPERVISOR') && !isManager(user)) {
    const as = await getAcademicSupervisorProfileForUser(user.id);
    adviserScope = true;
    if (placementId) {
      await assertAcademicSupervisorPlacementScope(placementId, as.id, false);
    } else {
      where.placement = {
        supervisorAssignments: { some: { academicSupervisorId: as.id, status: 'APPROVED' } },
      };
    }
  } else if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
    const hod = await getHodProfileForUser(user);
    where.placement = { ...(where.placement || {}), departmentId: hod.departmentId };
  }
  // COORDINATOR: no extra scope restriction

  // Company and academic supervisors never see unsubmitted student drafts.
  if (adviserScope) {
    where.status = where.status ? { equals: where.status, not: 'DRAFT' } : { not: 'DRAFT' };
  }

  const [rows, total] = await Promise.all([
    prisma.progressReport.findMany({
      where,
      orderBy: buildSortedOrder(sortBy, sortOrder, ALLOWED_SORT, 'periodStartDate'),
      skip: (page - 1) * limit,
      take: limit,
      include: {
        reviewedBy: { select: { id: true, firstName: true, lastName: true } },
        mentor:     { select: { id: true, firstName: true, lastName: true } },
        placement: {
          select: {
            id: true,
            student: {
              select: {
                id: true,
                studentId: true,
                user: { select: { id: true, firstName: true, lastName: true } },
              },
            },
            organization: { select: { id: true, name: true } },
          },
        },
      },
    }),
    prisma.progressReport.count({ where }),
  ]);

  return { rows, meta: getPaginationMeta(total, page, limit) };
}

// ─── Get one ──────────────────────────────────────────────────────────────────

export async function getById(user, id) {
  const prisma = getPrisma();
  
  const report = await prisma.progressReport.findUnique({
    where: { id },
    include: {
      reviewedBy: { select: { id: true, firstName: true, lastName: true } },
      mentor:     { select: { id: true, firstName: true, lastName: true } },
      placement: { 
        select: { 
          id: true, 
          studentId: true, 
          organizationId: true, 
          departmentId: true,
          student: {
            select: {
              id: true,
              studentId: true,
              user: { select: { id: true, firstName: true, lastName: true } },
            },
          },
          organization: { select: { id: true, name: true } },
        } 
      },
    },
  });
  
  if (!report) throw new AppError('Progress report not found', 404, 'NOT_FOUND');

  const p = report.placement;
  let adviserScope = false;
  if (user.roles.includes('STUDENT')) {
    const sp = await getStudentProfileForUser(user.id);
    if (p.studentId !== sp.id) throw new AppError('Progress report not found', { status: 404, code: 'NOT_FOUND' });
  } else if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    const cs = await getCompanySupervisorProfileForUser(user.id);
    adviserScope = true;
    if (p.organizationId !== cs.organizationId) throw new AppError('Progress report not found', { status: 404, code: 'NOT_FOUND' });
  } else if (user.roles.includes('ACADEMIC_SUPERVISOR') && !isManager(user)) {
    const as = await getAcademicSupervisorProfileForUser(user.id);
    adviserScope = true;
    await assertAcademicSupervisorPlacementScope(p.id, as.id, false);
  } else if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
    const hod = await getHodProfileForUser(user);
    if (p.departmentId !== hod.departmentId) throw new AppError('Progress report not found', { status: 404, code: 'NOT_FOUND' });
  }

  // Unsubmitted drafts stay private to the student (404 hides existence).
  if (adviserScope && report.status === 'DRAFT') {
    throw new AppError('Progress report not found', { status: 404, code: 'NOT_FOUND' });
  }

  return report;
}

// ─── Create (STUDENT) ─────────────────────────────────────────────────────────

export async function create(user, placementId, data, req) {
  if (!user.roles.includes('STUDENT'))
    throw new AppError('Only students can create progress reports', 403, 'FORBIDDEN');

  const prisma = getPrisma();
  const sp = await getStudentProfileForUser(user.id);
  await assertStudentOwnPlacement(placementId, sp.id);

  // Validate placement is ACTIVE
  const placement = await loadPlacement(placementId);
  if (placement.status !== 'ACTIVE')
    throw new AppError('Progress reports can only be created for active placements', 422, 'UNPROCESSABLE');

  // Check duplicate (MONTHLY type)
  if (data.reportType === 'MONTHLY' && data.monthNumber !== undefined) {
    const dup = await prisma.progressReport.findFirst({
      where: { placementId, reportType: 'MONTHLY', monthNumber: data.monthNumber },
    });
    if (dup) throw new AppError(`A monthly report for month ${data.monthNumber} already exists`, 409, 'CONFLICT');
  }

  const report = await prisma.progressReport.create({
    data: {
      placementId,
      reportType:      data.reportType ?? 'MONTHLY',
      monthNumber:     data.monthNumber     ?? null,
      milestoneLabel:  data.milestoneLabel  ?? null,
      periodStartDate: new Date(data.periodStartDate),
      periodEndDate:   new Date(data.periodEndDate),
      summary:         data.summary,
      achievements:    data.achievements    ?? null,
      challenges:      data.challenges      ?? null,
      learningOutcomes: data.learningOutcomes ?? null,
      hoursWorked:     data.hoursWorked     ?? null,
      status: 'DRAFT',
    },
  });

  await writeAuditLog({
    userId: user.id, action: AuditAction.PROGRESS_REPORT_CREATED,
    entityType: 'ProgressReport', entityId: report.id,
    ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'],
  });

  return report;
}

// ─── Update (STUDENT, own DRAFT) ─────────────────────────────────────────────

export async function update(user, id, placementId, data, req) {
  const prisma = getPrisma();
  const report = await getById(user, id, placementId);

  if (!user.roles.includes('STUDENT'))
    throw new AppError('Only students can edit progress reports', 403, 'FORBIDDEN');
  if (report.status !== 'DRAFT' && report.status !== 'RETURNED')
    throw new AppError('Only DRAFT or RETURNED reports can be edited', 422, 'UNPROCESSABLE');

  const updated = await prisma.progressReport.update({
    where: { id },
    data: {
      ...(data.summary          !== undefined && { summary: data.summary }),
      ...(data.achievements     !== undefined && { achievements: data.achievements }),
      ...(data.challenges       !== undefined && { challenges: data.challenges }),
      ...(data.learningOutcomes !== undefined && { learningOutcomes: data.learningOutcomes }),
      ...(data.hoursWorked      !== undefined && { hoursWorked: data.hoursWorked }),
      ...(data.periodStartDate  !== undefined && { periodStartDate: new Date(data.periodStartDate) }),
      ...(data.periodEndDate    !== undefined && { periodEndDate: new Date(data.periodEndDate) }),
    },
  });

  await writeAuditLog({
    userId: user.id, action: AuditAction.PROGRESS_REPORT_UPDATED,
    entityType: 'ProgressReport', entityId: id,
    ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'],
  });

  return updated;
}

// ─── Submit (STUDENT) ─────────────────────────────────────────────────────────

export async function submit(user, id, placementId, req) {
  if (!user.roles.includes('STUDENT'))
    throw new AppError('Only students can submit progress reports', 403, 'FORBIDDEN');

  const prisma = getPrisma();
  const report = await getById(user, id, placementId);
  if (report.status !== 'DRAFT' && report.status !== 'RETURNED')
    throw new AppError('Only DRAFT or RETURNED reports can be submitted', 422, 'UNPROCESSABLE');

  const updated = await prisma.progressReport.update({
    where: { id },
    data: { status: 'SUBMITTED', submittedAt: new Date() },
  });

  await writeAuditLog({
    userId: user.id, action: AuditAction.PROGRESS_REPORT_SUBMITTED,
    entityType: 'ProgressReport', entityId: id,
    ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'],
  });

  await notifyProgressReportSubmitted(updated).catch(() => {});
  return updated;
}

// ─── Review → Approve (ACADEMIC_SUPERVISOR / COORDINATOR / HOD) ──────────────

export async function approve(user, id, placementId, req) {
  const canReview = user.roles.some(r => ['ACADEMIC_SUPERVISOR', 'COORDINATOR', 'HOD'].includes(r));
  if (!canReview)
    throw new AppError('Insufficient permissions to approve reports', 403, 'FORBIDDEN');

  const prisma = getPrisma();
  const report = await getById(user, id, placementId);
  if (report.status !== 'SUBMITTED' && report.status !== 'REVIEWED')
    throw new AppError('Only SUBMITTED or REVIEWED reports can be approved', 422, 'UNPROCESSABLE');

  const updated = await prisma.progressReport.update({
    where: { id },
    data: {
      status: 'APPROVED',
      reviewedAt: new Date(),
      reviewedByUserId: user.id,
    },
  });

  await writeAuditLog({
    userId: user.id, action: AuditAction.PROGRESS_REPORT_APPROVED,
    entityType: 'ProgressReport', entityId: id,
    ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'],
  });

  await notifyProgressReportApproved(updated).catch(() => {});
  return updated;
}

// ─── Return (ACADEMIC_SUPERVISOR / COORDINATOR / HOD) ────────────────────────

export async function returnReport(user, id, placementId, reason, req) {
  const canReview = user.roles.some(r => ['ACADEMIC_SUPERVISOR', 'COORDINATOR', 'HOD'].includes(r));
  if (!canReview)
    throw new AppError('Insufficient permissions to return reports', 403, 'FORBIDDEN');
  if (!reason?.trim())
    throw new AppError('A return reason is required', 422, 'UNPROCESSABLE');

  const prisma = getPrisma();
  const report = await getById(user, id, placementId);
  if (report.status !== 'SUBMITTED' && report.status !== 'REVIEWED')
    throw new AppError('Only SUBMITTED or REVIEWED reports can be returned', 422, 'UNPROCESSABLE');

  const updated = await prisma.progressReport.update({
    where: { id },
    data: {
      status: 'RETURNED',
      reviewedAt: new Date(),
      reviewedByUserId: user.id,
      rejectionReason: reason.trim(),
    },
  });

  await writeAuditLog({
    userId: user.id, action: AuditAction.PROGRESS_REPORT_RETURNED,
    entityType: 'ProgressReport', entityId: id,
    ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'],
  });

  await notifyProgressReportReturned(updated).catch(() => {});
  return updated;
}

// ─── Mentor sign-off (ACADEMIC_SUPERVISOR acting as mentor) ──────────────────

export async function mentorSignOff(user, id, placementId, req) {
  const canSign = user.roles.some(r => ['ACADEMIC_SUPERVISOR', 'COORDINATOR', 'HOD'].includes(r));
  if (!canSign)
    throw new AppError('Insufficient permissions for mentor sign-off', 403, 'FORBIDDEN');

  const prisma = getPrisma();
  const report = await getById(user, id, placementId);
  if (report.mentorSignedAt)
    throw new AppError('Report has already been signed by a mentor', 409, 'CONFLICT');

  const updated = await prisma.progressReport.update({
    where: { id },
    data: { mentorSignedAt: new Date(), mentorUserId: user.id },
  });

  await writeAuditLog({
    userId: user.id, action: AuditAction.PROGRESS_REPORT_MENTOR_SIGNED,
    entityType: 'ProgressReport', entityId: id,
    ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'],
  });

  return updated;
}

/**
 * Generate expected monthly report schedule based on placement dates.
 * Returns an array of { monthNumber, periodStartDate, periodEndDate, label }
 * objects — does NOT create records, just describes what is expected.
 * Duration is derived from actual placement dates (never hard-coded).
 */
export function generateMonthlySchedule(startDate, endDate) {
  const start = new Date(startDate);
  const end   = new Date(endDate);
  const schedule = [];

  let current = new Date(start);
  let month = 1;

  while (current < end) {
    const periodStart = new Date(current);
    const nextMonth   = new Date(current);
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    const periodEnd = nextMonth > end ? new Date(end) : new Date(nextMonth - 1);

    schedule.push({
      monthNumber:     month,
      periodStartDate: periodStart.toISOString().slice(0, 10),
      periodEndDate:   periodEnd.toISOString().slice(0, 10),
      label:           `Month ${month}`,
    });

    current = nextMonth;
    month++;
  }

  return schedule;
}
