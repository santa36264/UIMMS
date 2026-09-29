import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { writeAuditLog, AuditAction } from './auditService.js';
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
 * Daily Activity (Logbook) service — Stage 12.
 *
 * Authorization matrix:
 *   STUDENT        — create/edit/delete own activities on own ACTIVE placement
 *   COMPANY_SUPERVISOR — read-only, org-scoped
 *   ACADEMIC_SUPERVISOR — read-only, APPROVED-assignment-scoped
 *   COORDINATOR    — read-only, all placements
 *   HOD            — read-only, own department placements
 */

const ACTIVITY_SELECT = {
  id: true,
  placementId: true,
  activityDate: true,
  weekNumber: true,
  activities: true,
  skillsCompetencies: true,
  challenges: true,
  studentReflection: true,
  status: true,
  submittedAt: true,
  reviewedAt: true,
  reviewedByUserId: true,
  createdAt: true,
  updatedAt: true,
  placement: {
    select: {
      id: true,
      student: {
        select: {
          id: true,
          studentId: true,
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
            },
          },
        },
      },
      organization: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  },
};

const ALLOWED_SORT = ['activityDate', 'weekNumber', 'status', 'createdAt'];

function buildAuditCtx(req) {
  return { ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'] };
}

// ─────────────────────────────────────────────────────────────────────────────
// LIST
// ─────────────────────────────────────────────────────────────────────────────

export async function listActivities(user, query) {
  const prisma = getPrisma();
  const { 
    placementId, 
    status, 
    weekNumber, 
    dateFrom, 
    dateTo, 
    periodId,        // NEW: Internship period filter
    departmentId,    // NEW: Department filter
    organizationId,  // NEW: Organization filter
    season,          // NEW: Season filter
    page, 
    limit, 
    sortBy, 
    sortOrder 
  } = query;

  let where = {};
  if (placementId) where.placementId = placementId;
  if (status) where.status = status;
  if (weekNumber) where.weekNumber = weekNumber;
  if (dateFrom || dateTo) {
    where.activityDate = {};
    if (dateFrom) where.activityDate.gte = new Date(dateFrom);
    if (dateTo)   where.activityDate.lte = new Date(dateTo);
  }

  // NEW: Internship period filter (CRITICAL for performance)
  if (periodId && periodId !== 'all') {
    where.placement = {
      ...(where.placement || {}),
      internshipPeriodId: periodId
    };
  }

  // NEW: Department filter
  if (departmentId) {
    where.placement = {
      ...(where.placement || {}),
      departmentId
    };
  }

  // NEW: Organization filter
  if (organizationId) {
    where.placement = {
      ...(where.placement || {}),
      organizationId
    };
  }

  // NEW: Season filter
  if (season) {
    where.placement = {
      ...(where.placement || {}),
      season
    };
  }

  // Scope based on caller role
  let adviserScope = false;
  if (user.roles.includes('STUDENT')) {
    const sp = await getStudentProfileForUser(user.id);
    where.placement = { ...(where.placement || {}), studentId: sp.id };
    if (placementId) {
      // Verify the explicitly requested placementId belongs to this student
      await assertStudentOwnPlacement(placementId, sp.id, false);
    }
  } else if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    const cs = await getCompanySupervisorProfileForUser(user.id);
    adviserScope = true;
    if (placementId) {
      await assertCompanySupervisorPlacementScope(placementId, cs.organizationId, false);
    } else {
      where.placement = { ...(where.placement || {}), organizationId: cs.organizationId };
    }
  } else if (user.roles.includes('ACADEMIC_SUPERVISOR') && !isManager(user)) {
    const as = await getAcademicSupervisorProfileForUser(user.id);
    adviserScope = true;
    if (placementId) {
      await assertAcademicSupervisorPlacementScope(placementId, as.id, false);
    } else {
      where.placement = {
        ...(where.placement || {}),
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

  const [total, items] = await prisma.$transaction([
    prisma.dailyActivity.count({ where }),
    prisma.dailyActivity.findMany({
      where,
      select: ACTIVITY_SELECT,
      orderBy: buildSortedOrder(sortBy, sortOrder, ALLOWED_SORT, 'activityDate'),
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items, meta: getPaginationMeta(total, page, limit) };
}

// ─────────────────────────────────────────────────────────────────────────────
// GET ONE
// ─────────────────────────────────────────────────────────────────────────────

export async function getActivity(id, user) {
  const prisma = getPrisma();
  const activity = await prisma.dailyActivity.findUnique({
    where: { id },
    select: { ...ACTIVITY_SELECT, placement: { select: { id: true, studentId: true, organizationId: true, departmentId: true } } },
  });
  if (!activity) throw new AppError('Daily activity not found', { status: 404, code: 'NOT_FOUND' });

  const p = activity.placement;
  let adviserScope = false;
  if (user.roles.includes('STUDENT')) {
    const sp = await getStudentProfileForUser(user.id);
    if (p.studentId !== sp.id) throw new AppError('Daily activity not found', { status: 404, code: 'NOT_FOUND' });
  } else if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    const cs = await getCompanySupervisorProfileForUser(user.id);
    adviserScope = true;
    if (p.organizationId !== cs.organizationId) throw new AppError('Daily activity not found', { status: 404, code: 'NOT_FOUND' });
  } else if (user.roles.includes('ACADEMIC_SUPERVISOR') && !isManager(user)) {
    const as = await getAcademicSupervisorProfileForUser(user.id);
    adviserScope = true;
    await assertAcademicSupervisorPlacementScope(p.id, as.id, false);
  } else if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
    const hod = await getHodProfileForUser(user);
    if (p.departmentId !== hod.departmentId) throw new AppError('Daily activity not found', { status: 404, code: 'NOT_FOUND' });
  }

  // Unsubmitted drafts stay private to the student (404 hides existence).
  if (adviserScope && activity.status === 'DRAFT') {
    throw new AppError('Daily activity not found', { status: 404, code: 'NOT_FOUND' });
  }

  // strip nested placement from response
  const { placement: _, ...rest } = activity;
  return rest;
}

// ─────────────────────────────────────────────────────────────────────────────
// CREATE
// ─────────────────────────────────────────────────────────────────────────────

export async function createActivity(body, user, req) {
  const prisma = getPrisma();
  const { placementId, activityDate, weekNumber, activities, skillsCompetencies, challenges, studentReflection } = body;

  const sp = await getStudentProfileForUser(user.id);
  await assertStudentOwnPlacement(placementId, sp.id, true); // must be ACTIVE

  const activity = await prisma.dailyActivity.create({
    data: {
      placementId,
      activityDate: new Date(activityDate),
      weekNumber,
      activities,
      skillsCompetencies: skillsCompetencies || null,
      challenges: challenges || null,
      studentReflection: studentReflection || null,
      status: 'DRAFT',
    },
    select: ACTIVITY_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.DAILY_ACTIVITY_CREATED,
    entityType: 'DailyActivity',
    entityId: activity.id,
    newValue: { placementId, activityDate, weekNumber },
    ...buildAuditCtx(req),
  });

  return activity;
}

// ─────────────────────────────────────────────────────────────────────────────
// UPDATE
// ─────────────────────────────────────────────────────────────────────────────

export async function updateActivity(id, body, user, req) {
  const prisma = getPrisma();

  const existing = await prisma.dailyActivity.findUnique({
    where: { id },
    select: { ...ACTIVITY_SELECT, placement: { select: { studentId: true, status: true } } },
  });
  if (!existing) throw new AppError('Daily activity not found', { status: 404, code: 'NOT_FOUND' });

  const sp = await getStudentProfileForUser(user.id);
  if (existing.placement.studentId !== sp.id) {
    throw new AppError('Daily activity not found', { status: 404, code: 'NOT_FOUND' });
  }
  // Only allow editing DRAFT activities
  if (existing.status !== 'DRAFT') {
    throw new AppError('Only DRAFT activities can be edited', { status: 422, code: 'UNPROCESSABLE' });
  }

  const { activities, skillsCompetencies, challenges, studentReflection, activityDate, weekNumber } = body;
  const data = {};
  if (activities !== undefined) data.activities = activities;
  if (skillsCompetencies !== undefined) data.skillsCompetencies = skillsCompetencies;
  if (challenges !== undefined) data.challenges = challenges;
  if (studentReflection !== undefined) data.studentReflection = studentReflection;
  if (activityDate !== undefined) data.activityDate = new Date(activityDate);
  if (weekNumber !== undefined) data.weekNumber = weekNumber;

  const updated = await prisma.dailyActivity.update({ where: { id }, data, select: ACTIVITY_SELECT });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.DAILY_ACTIVITY_UPDATED,
    entityType: 'DailyActivity',
    entityId: id,
    oldValue: { status: existing.status },
    newValue: data,
    ...buildAuditCtx(req),
  });

  return updated;
}

// ─────────────────────────────────────────────────────────────────────────────
// DELETE (student owns, only DRAFT)
// ─────────────────────────────────────────────────────────────────────────────

export async function deleteActivity(id, user, req) {
  const prisma = getPrisma();

  const existing = await prisma.dailyActivity.findUnique({
    where: { id },
    select: { id: true, status: true, placement: { select: { studentId: true } } },
  });
  if (!existing) throw new AppError('Daily activity not found', { status: 404, code: 'NOT_FOUND' });

  const sp = await getStudentProfileForUser(user.id);
  if (existing.placement.studentId !== sp.id) {
    throw new AppError('Daily activity not found', { status: 404, code: 'NOT_FOUND' });
  }
  if (existing.status !== 'DRAFT') {
    throw new AppError('Only DRAFT activities can be deleted', { status: 422, code: 'UNPROCESSABLE' });
  }

  await prisma.dailyActivity.delete({ where: { id } });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.DAILY_ACTIVITY_DELETED,
    entityType: 'DailyActivity',
    entityId: id,
    ...buildAuditCtx(req),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// SUBMIT (student owns, DRAFT → SUBMITTED)
// ─────────────────────────────────────────────────────────────────────────────

export async function submitActivity(id, user, req) {
  const prisma = getPrisma();

  const existing = await prisma.dailyActivity.findUnique({
    where: { id },
    select: { id: true, status: true, placement: { select: { studentId: true } } },
  });
  if (!existing) throw new AppError('Daily activity not found', { status: 404, code: 'NOT_FOUND' });

  const sp = await getStudentProfileForUser(user.id);
  if (existing.placement.studentId !== sp.id) {
    throw new AppError('Daily activity not found', { status: 404, code: 'NOT_FOUND' });
  }
  if (existing.status !== 'DRAFT') {
    throw new AppError('Activity has already been submitted', { status: 422, code: 'UNPROCESSABLE' });
  }

  const updated = await prisma.dailyActivity.update({
    where: { id },
    data: {
      status: 'SUBMITTED',
      submittedAt: new Date(),
    },
    select: ACTIVITY_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.DAILY_ACTIVITY_SUBMITTED,
    entityType: 'DailyActivity',
    entityId: id,
    newValue: { status: 'SUBMITTED' },
    ...buildAuditCtx(req),
  });

  return updated;
}

// ─────────────────────────────────────────────────────────────────────────────
// APPROVE (COMPANY_SUPERVISOR: SUBMITTED → APPROVED)
// ─────────────────────────────────────────────────────────────────────────────

export async function approveActivity(id, user, req) {
  const prisma = getPrisma();

  const existing = await prisma.dailyActivity.findUnique({
    where: { id },
    select: { ...ACTIVITY_SELECT, placement: { select: { id: true, organizationId: true, departmentId: true } } },
  });

  if (!existing) throw new AppError('Daily activity not found', { status: 404, code: 'NOT_FOUND' });

  // Authorization: COMPANY_SUPERVISOR for their organization
  if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    const cs = await getCompanySupervisorProfileForUser(user.id);
    if (existing.placement.organizationId !== cs.organizationId) {
      throw new AppError('Daily activity not found', { status: 404, code: 'NOT_FOUND' });
    }
  } else if (!user.roles.includes('COORDINATOR') && !user.roles.includes('HOD')) {
    throw new AppError('Insufficient permissions', { status: 403, code: 'FORBIDDEN' });
  }

  const allowed = ['SUBMITTED', 'REVIEWED'];
  if (!allowed.includes(existing.status)) {
    throw new AppError(`Activity cannot be approved from status ${existing.status}`, { status: 422, code: 'UNPROCESSABLE' });
  }

  const updated = await prisma.dailyActivity.update({
    where: { id },
    data: {
      status: 'APPROVED',
      reviewedAt: new Date(),
      reviewedByUserId: user.id,
    },
    select: ACTIVITY_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.DAILY_ACTIVITY_REVIEWED,
    entityType: 'DailyActivity',
    entityId: id,
    oldValue: { status: existing.status },
    newValue: { status: 'APPROVED' },
    ...buildAuditCtx(req),
  });

  return updated;
}

// ─────────────────────────────────────────────────────────────────────────────
// RETURN (COMPANY_SUPERVISOR: SUBMITTED → RETURNED)
// ─────────────────────────────────────────────────────────────────────────────

export async function returnActivity(id, user, reason, req) {
  const prisma = getPrisma();

  const existing = await prisma.dailyActivity.findUnique({
    where: { id },
    select: { ...ACTIVITY_SELECT, placement: { select: { id: true, organizationId: true, departmentId: true } } },
  });

  if (!existing) throw new AppError('Daily activity not found', { status: 404, code: 'NOT_FOUND' });

  // Authorization: COMPANY_SUPERVISOR for their organization
  if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    const cs = await getCompanySupervisorProfileForUser(user.id);
    if (existing.placement.organizationId !== cs.organizationId) {
      throw new AppError('Daily activity not found', { status: 404, code: 'NOT_FOUND' });
    }
  } else if (!user.roles.includes('COORDINATOR') && !user.roles.includes('HOD')) {
    throw new AppError('Insufficient permissions', { status: 403, code: 'FORBIDDEN' });
  }

  const allowed = ['SUBMITTED', 'REVIEWED'];
  if (!allowed.includes(existing.status)) {
    throw new AppError(`Activity cannot be returned from status ${existing.status}`, { status: 422, code: 'UNPROCESSABLE' });
  }

  // Note: Daily activities don't have a rejectionReason field, so we just set status to DRAFT
  const updated = await prisma.dailyActivity.update({
    where: { id },
    data: {
      status: 'DRAFT',
      reviewedAt: new Date(),
      reviewedByUserId: user.id,
    },
    select: ACTIVITY_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.DAILY_ACTIVITY_REVIEWED,
    entityType: 'DailyActivity',
    entityId: id,
    oldValue: { status: existing.status },
    newValue: { status: 'DRAFT', reason },
    ...buildAuditCtx(req),
  });

  return updated;
}

export default { listActivities, getActivity, createActivity, updateActivity, deleteActivity, submitActivity, approveActivity, returnActivity };
