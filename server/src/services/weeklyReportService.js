import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import {
  notifyWeeklyReportSubmitted,
  notifyWeeklyReportReturned,
  notifyWeeklyReportApproved,
} from './notificationService.js';
import {
  getStudentProfileForUser,
  assertStudentOwnPlacement,
  getCompanySupervisorProfileForUser,
  assertCompanySupervisorPlacementScope,
  getAcademicSupervisorProfileForUser,
  assertAcademicSupervisorPlacementScope,
  getHodProfileForUser,
  isManager,
} from './stage12Scopes.js';

/**
 * Weekly Report service — Stage 12.
 *
 * Status lifecycle (WeeklyReportStatus enum):
 *   DRAFT → SUBMITTED → COMPANY_REVIEW → APPROVED
 *                                       → RETURNED → SUBMITTED (resubmit)
 *
 * Authorization:
 *   STUDENT          — create/edit DRAFT, submit own report, resubmit RETURNED
 *   COMPANY_SUPERVISOR — view org-scoped, approve/return SUBMITTED/COMPANY_REVIEW
 *   ACADEMIC_SUPERVISOR — read-only, APPROVED-assignment-scoped
 *   COORDINATOR      — read-only administrative access
 *   HOD              — read-only, own-department scope
 */

const REPORT_SELECT = {
  id: true,
  placementId: true,
  weekNumber: true,
  weekStartDate: true,
  weekEndDate: true,
  summary: true,
  learningOutcomes: true,
  challenges: true,
  studentReflection: true,
  status: true,
  submittedAt: true,
  reviewedAt: true,
  reviewedByUserId: true,
  rejectionReason: true,
  createdAt: true,
  updatedAt: true,
  // Reviewers (HOD / company / academic supervisor) must be able to tell whose
  // report they are looking at — the list is not filtered to a single student.
  // getReport() overrides this with its own narrow placement select.
  placement: {
    select: {
      id: true,
      student: {
        select: {
          id: true,
          user: { select: { firstName: true, lastName: true } },
        },
      },
      organization: { select: { id: true, name: true } },
    },
  },
};

const ALLOWED_SORT = ['weekNumber', 'weekStartDate', 'status', 'submittedAt', 'createdAt'];

function buildAuditCtx(req) {
  return { ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'] };
}

// ─────────────────────────────────────────────────────────────────────────────
// LIST
// ─────────────────────────────────────────────────────────────────────────────

export async function listReports(user, query) {
  const prisma = getPrisma();
  const { 
    placementId, status, weekNumber, 
    periodId, departmentId, organizationId, season,
    page, limit, sortBy, sortOrder 
  } = query;

  let where = {};
  if (placementId) where.placementId = placementId;
  if (status)      where.status = status;
  if (weekNumber)  where.weekNumber = weekNumber;
  // True when the caller is scoped as a company/academic adviser (not staff).
  let adviserScope = false;
  // Filter by internship period, department, organization, season
  const placementWhere = {};
  if (periodId) placementWhere.internshipPeriodId = periodId;
  if (departmentId) placementWhere.departmentId = departmentId;
  if (organizationId) placementWhere.organizationId = organizationId;
  if (season && periodId) {
    placementWhere.internshipPeriod = { season };
  }
  if (Object.keys(placementWhere).length > 0) {
    where.placement = { ...where.placement, ...placementWhere };
  }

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

  // Company and academic supervisors never see unsubmitted student drafts.
  if (adviserScope) {
    where.status = where.status ? { equals: where.status, not: 'DRAFT' } : { not: 'DRAFT' };
  }

  const [total, items] = await prisma.$transaction([
    prisma.weeklyReport.count({ where }),
    prisma.weeklyReport.findMany({
      where,
      select: REPORT_SELECT,
      orderBy: buildSortedOrder(sortBy, sortOrder, ALLOWED_SORT, 'weekNumber'),
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items, meta: getPaginationMeta(total, page, limit) };
}

// ─────────────────────────────────────────────────────────────────────────────
// GET ONE
// ─────────────────────────────────────────────────────────────────────────────

export async function getReport(id, user) {
  const prisma = getPrisma();
  const report = await prisma.weeklyReport.findUnique({
    where: { id },
    select: { ...REPORT_SELECT, placement: { select: { id: true, studentId: true, organizationId: true, departmentId: true } } },
  });
  if (!report) throw new AppError('Weekly report not found', { status: 404, code: 'NOT_FOUND' });

  const p = report.placement;
  let adviserScope = false;
  if (user.roles.includes('STUDENT')) {
    const sp = await getStudentProfileForUser(user.id);
    if (p.studentId !== sp.id) throw new AppError('Weekly report not found', { status: 404, code: 'NOT_FOUND' });
  } else if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    const cs = await getCompanySupervisorProfileForUser(user.id);
    adviserScope = true;
    if (p.organizationId !== cs.organizationId) throw new AppError('Weekly report not found', { status: 404, code: 'NOT_FOUND' });
  } else if (user.roles.includes('ACADEMIC_SUPERVISOR') && !isManager(user)) {
    const as = await getAcademicSupervisorProfileForUser(user.id);
    adviserScope = true;
    await assertAcademicSupervisorPlacementScope(p.id, as.id, false);
  } else if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
    const hod = await getHodProfileForUser(user);
    if (p.departmentId !== hod.departmentId) throw new AppError('Weekly report not found', { status: 404, code: 'NOT_FOUND' });
  }

  // Unsubmitted drafts stay private to the student (404 hides existence).
  if (adviserScope && report.status === 'DRAFT') {
    throw new AppError('Weekly report not found', { status: 404, code: 'NOT_FOUND' });
  }

  const { placement: _, ...rest } = report;
  return rest;
}

// ─────────────────────────────────────────────────────────────────────────────
// CREATE (STUDENT, own ACTIVE placement)
// ─────────────────────────────────────────────────────────────────────────────

export async function createReport(body, user, req) {
  const prisma = getPrisma();
  const { placementId, weekNumber, weekStartDate, weekEndDate, summary, learningOutcomes, challenges, studentReflection } = body;

  const sp = await getStudentProfileForUser(user.id);
  await assertStudentOwnPlacement(placementId, sp.id, true);

  const report = await prisma.weeklyReport.create({
    data: {
      placementId,
      weekNumber,
      weekStartDate: new Date(weekStartDate),
      weekEndDate: new Date(weekEndDate),
      summary,
      learningOutcomes: learningOutcomes || null,
      challenges: challenges || null,
      studentReflection: studentReflection || null,
      status: 'DRAFT',
    },
    select: REPORT_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.WEEKLY_REPORT_CREATED,
    entityType: 'WeeklyReport',
    entityId: report.id,
    newValue: { placementId, weekNumber },
    ...buildAuditCtx(req),
  });

  return report;
}

// ─────────────────────────────────────────────────────────────────────────────
// UPDATE DRAFT (STUDENT, own, DRAFT only)
// ─────────────────────────────────────────────────────────────────────────────

export async function updateReport(id, body, user, req) {
  const prisma = getPrisma();

  const existing = await prisma.weeklyReport.findUnique({
    where: { id },
    select: { ...REPORT_SELECT, placement: { select: { studentId: true } } },
  });
  if (!existing) throw new AppError('Weekly report not found', { status: 404, code: 'NOT_FOUND' });

  const sp = await getStudentProfileForUser(user.id);
  if (existing.placement.studentId !== sp.id) throw new AppError('Weekly report not found', { status: 404, code: 'NOT_FOUND' });
  if (existing.status !== 'DRAFT') throw new AppError('Only DRAFT reports can be edited directly', { status: 422, code: 'UNPROCESSABLE' });

  const { summary, learningOutcomes, challenges, studentReflection, weekStartDate, weekEndDate } = body;
  const data = {};
  if (summary !== undefined)           data.summary = summary;
  if (learningOutcomes !== undefined)  data.learningOutcomes = learningOutcomes;
  if (challenges !== undefined)        data.challenges = challenges;
  if (studentReflection !== undefined) data.studentReflection = studentReflection;
  if (weekStartDate !== undefined)     data.weekStartDate = new Date(weekStartDate);
  if (weekEndDate !== undefined)       data.weekEndDate = new Date(weekEndDate);

  const updated = await prisma.weeklyReport.update({ where: { id }, data, select: REPORT_SELECT });

  return updated;
}

// ─────────────────────────────────────────────────────────────────────────────
// SUBMIT (STUDENT: DRAFT → SUBMITTED)
// ─────────────────────────────────────────────────────────────────────────────

export async function submitReport(id, user, req) {
  const prisma = getPrisma();

  const report = await prisma.weeklyReport.findUnique({
    where: { id },
    select: { ...REPORT_SELECT, placement: { select: { studentId: true, status: true } } },
  });
  if (!report) throw new AppError('Weekly report not found', { status: 404, code: 'NOT_FOUND' });

  const sp = await getStudentProfileForUser(user.id);
  if (report.placement.studentId !== sp.id) throw new AppError('Weekly report not found', { status: 404, code: 'NOT_FOUND' });
  if (report.placement.status !== 'ACTIVE') throw new AppError('Placement must be ACTIVE to submit reports', { status: 422, code: 'UNPROCESSABLE' });

  const allowed = ['DRAFT', 'RETURNED'];
  if (!allowed.includes(report.status)) {
    throw new AppError(`Report cannot be submitted from status ${report.status}`, { status: 422, code: 'UNPROCESSABLE' });
  }

  const auditAction = report.status === 'RETURNED' ? AuditAction.WEEKLY_REPORT_RESUBMITTED : AuditAction.WEEKLY_REPORT_SUBMITTED;

  const updated = await prisma.$transaction(async (tx) => {
    const r = await tx.weeklyReport.update({
      where: { id },
      data: { status: 'SUBMITTED', submittedAt: new Date(), rejectionReason: null },
      select: REPORT_SELECT,
    });
    return r;
  });

  await writeAuditLog({
    userId: user.id,
    action: auditAction,
    entityType: 'WeeklyReport',
    entityId: id,
    oldValue: { status: report.status },
    newValue: { status: 'SUBMITTED' },
    ...buildAuditCtx(req),
  });

  await notifyWeeklyReportSubmitted(report.placementId, report.weekNumber);

  return updated;
}

// ─────────────────────────────────────────────────────────────────────────────
// APPROVE (COMPANY_SUPERVISOR: SUBMITTED/COMPANY_REVIEW → APPROVED)
// ─────────────────────────────────────────────────────────────────────────────

export async function approveReport(id, user, req) {
  const prisma = getPrisma();

  const report = await prisma.weeklyReport.findUnique({
    where: { id },
    select: { ...REPORT_SELECT, placement: { select: { id: true, organizationId: true } } },
  });
  if (!report) throw new AppError('Weekly report not found', { status: 404, code: 'NOT_FOUND' });

  const cs = await getCompanySupervisorProfileForUser(user.id);
  if (report.placement.organizationId !== cs.organizationId) {
    throw new AppError('Weekly report not found', { status: 404, code: 'NOT_FOUND' });
  }

  const allowed = ['SUBMITTED', 'COMPANY_REVIEW'];
  if (!allowed.includes(report.status)) {
    throw new AppError(`Report cannot be approved from status ${report.status}`, { status: 422, code: 'UNPROCESSABLE' });
  }

  const updated = await prisma.$transaction(async (tx) => {
    return tx.weeklyReport.update({
      where: { id },
      data: {
        status: 'APPROVED',
        reviewedAt: new Date(),
        reviewedByUserId: user.id,
        rejectionReason: null,
      },
      select: REPORT_SELECT,
    });
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.WEEKLY_REPORT_APPROVED,
    entityType: 'WeeklyReport',
    entityId: id,
    oldValue: { status: report.status },
    newValue: { status: 'APPROVED' },
    ...buildAuditCtx(req),
  });

  await notifyWeeklyReportApproved(report.placementId, report.weekNumber);

  return updated;
}

// ─────────────────────────────────────────────────────────────────────────────
// RETURN (COMPANY_SUPERVISOR: SUBMITTED/COMPANY_REVIEW → RETURNED)
// ─────────────────────────────────────────────────────────────────────────────

export async function returnReport(id, body, user, req) {
  const prisma = getPrisma();
  const reason = body.reason?.trim();
  if (!reason) throw new AppError('Rejection reason is required', { status: 422, code: 'VALIDATION_ERROR' });

  const report = await prisma.weeklyReport.findUnique({
    where: { id },
    select: { ...REPORT_SELECT, placement: { select: { organizationId: true } } },
  });
  if (!report) throw new AppError('Weekly report not found', { status: 404, code: 'NOT_FOUND' });

  const cs = await getCompanySupervisorProfileForUser(user.id);
  if (report.placement.organizationId !== cs.organizationId) {
    throw new AppError('Weekly report not found', { status: 404, code: 'NOT_FOUND' });
  }

  const allowed = ['SUBMITTED', 'COMPANY_REVIEW'];
  if (!allowed.includes(report.status)) {
    throw new AppError(`Report cannot be returned from status ${report.status}`, { status: 422, code: 'UNPROCESSABLE' });
  }

  const updated = await prisma.$transaction(async (tx) => {
    return tx.weeklyReport.update({
      where: { id },
      data: {
        status: 'RETURNED',
        reviewedAt: new Date(),
        reviewedByUserId: user.id,
        rejectionReason: reason,
      },
      select: REPORT_SELECT,
    });
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.WEEKLY_REPORT_RETURNED,
    entityType: 'WeeklyReport',
    entityId: id,
    oldValue: { status: report.status },
    newValue: { status: 'RETURNED', rejectionReason: reason },
    ...buildAuditCtx(req),
  });

  await notifyWeeklyReportReturned(report.placementId, report.weekNumber, reason);

  return updated;
}

export default { listReports, getReport, createReport, updateReport, submitReport, approveReport, returnReport };
