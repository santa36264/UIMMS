import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import {
  notifyPlacementRequestSubmitted,
  notifyPlacementRequestApproved,
  notifyPlacementRequestRejected,
} from './notificationService.js';

/**
 * Placement request service (student-found + opportunity-based requests).
 *
 * Workflow (controlled transitions, enforced server-side) — see workflows.md:
 *
 *   DRAFT -> SUBMITTED        STUDENT (own), sets submittedAt
 *   SUBMITTED -> UNDER_REVIEW COORDINATOR/HOD (start-review)
 *   UNDER_REVIEW -> APPROVED  COORDINATOR/HOD (does NOT create a Placement in
 *                            Stage 08 — placement lifecycle is a later stage)
 *   UNDER_REVIEW -> REJECTED  COORDINATOR/HOD (sets rejectionReason)
 *   DRAFT/SUBMITTED -> CANCELLED  STUDENT (own) or COORDINATOR/HOD
 *
 * Student identity is always derived server-side from req.user -> StudentProfile.
 * The client can never set studentId, status, submittedAt, reviewedByUserId,
 * reviewedAt, or rejectionReason on create/edit.
 *
 * Historical requests (including rejected ones) are never overwritten/deleted.
 */

const REQUEST_INCLUDE = {
  organization: { select: { id: true, name: true, city: true, isActive: true } },
  academicYear: { select: { id: true, name: true, isActive: true } },
  requestedDepartment: { select: { id: true, name: true, code: true } },
  student: {
    select: {
      id: true,
      studentId: true,
      department: { select: { id: true, name: true, code: true } },
      user: { select: { id: true, firstName: true, lastName: true, email: true } },
    },
  },
  reviewedBy: { select: { id: true, firstName: true, lastName: true } },
};

const REQUEST_SELECT = {
  id: true,
  studentId: true,
  organizationId: true,
  academicYearId: true,
  requestedDepartmentId: true,
  reason: true,
  status: true,
  submittedAt: true,
  reviewedAt: true,
  reviewedByUserId: true,
  rejectionReason: true,
  createdAt: true,
  updatedAt: true,
  // Nested relations needed for list display
  organization:        { select: { id: true, name: true, city: true } },
  requestedDepartment: { select: { id: true, name: true, code: true } },
  academicYear:        { select: { id: true, name: true } },
  student: {
    select: {
      id: true,
      studentId: true,
      department: { select: { id: true, name: true, code: true } },
      user: { select: { id: true, firstName: true, lastName: true, email: true } },
    },
  },
  reviewedBy: { select: { id: true, firstName: true, lastName: true } },
};

const ALLOWED_TRANSITIONS = {
  SUBMIT: { from: ['DRAFT'], to: 'SUBMITTED' },
  START_REVIEW: { from: ['SUBMITTED'], to: 'UNDER_REVIEW' },
  APPROVE: { from: ['UNDER_REVIEW'], to: 'APPROVED' },
  REJECT: { from: ['UNDER_REVIEW'], to: 'REJECTED' },
  CANCEL: { from: ['DRAFT', 'SUBMITTED'], to: 'CANCELLED' },
};

function assertValidTransition(fromStatus, action) {
  const rule = ALLOWED_TRANSITIONS[action];
  if (!rule || !rule.from.includes(fromStatus)) {
    throw new AppError('Invalid placement request status transition', {
      status: 409,
      code: 'CONFLICT',
    });
  }
}

async function getStudentProfile(userId) {
  const prisma = getPrisma();
  const profile = await prisma.studentProfile.findUnique({ where: { userId } });
  if (!profile) {
    throw new AppError('Student profile not found for the authenticated account', {
      status: 403,
      code: 'FORBIDDEN',
    });
  }
  return profile;
}

async function assertAcademicYear(academicYearId) {
  const prisma = getPrisma();
  const year = await prisma.academicYear.findUnique({ where: { id: academicYearId } });
  if (!year) throw new AppError('Academic year not found', { status: 404, code: 'NOT_FOUND' });
  return year;
}

async function assertDepartment(departmentId) {
  const prisma = getPrisma();
  const department = await prisma.department.findUnique({ where: { id: departmentId } });
  if (!department || !department.isActive) {
    throw new AppError('Department not found', { status: 404, code: 'NOT_FOUND' });
  }
  return department;
}

async function resolveOrganizationId(organizationId, opportunityId) {
  const prisma = getPrisma();

  if (opportunityId) {
    const opportunity = await prisma.internshipOpportunity.findUnique({
      where: { id: opportunityId },
    });
    if (!opportunity) {
      throw new AppError('Opportunity not found', { status: 404, code: 'NOT_FOUND' });
    }
    return opportunity.organizationId;
  }

  const organization = await prisma.organization.findUnique({ where: { id: organizationId } });
  if (!organization) {
    throw new AppError('Organization not found', { status: 404, code: 'NOT_FOUND' });
  }
  return organization.id;
}

function toResponse(request) {
  return {
    id: request.id,
    studentId: request.studentId,
    organizationId: request.organizationId,
    academicYearId: request.academicYearId,
    requestedDepartmentId: request.requestedDepartmentId,
    reason: request.reason,
    status: request.status,
    submittedAt: request.submittedAt,
    reviewedAt: request.reviewedAt,
    reviewedByUserId: request.reviewedByUserId,
    rejectionReason: request.rejectionReason,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
    // Nested — present when REQUEST_SELECT includes them
    organization:        request.organization        ?? undefined,
    requestedDepartment: request.requestedDepartment ?? undefined,
    academicYear:        request.academicYear        ?? undefined,
    student:             request.student             ?? undefined,
    reviewedBy:          request.reviewedBy          ?? undefined,
  };
}

// ============================================================
// CREATE
// ============================================================

export async function createRequest(userId, payload, actor, req) {
  const prisma = getPrisma();
  const student = await getStudentProfile(userId);

  // Always use the student's own department — never trust client-supplied departmentId.
  // A student MUST NOT be able to submit a request to another department by
  // editing the payload.
  const departmentId = student.departmentId;
  await assertDepartment(departmentId);
  await assertAcademicYear(payload.academicYearId);
  const organizationId = await resolveOrganizationId(payload.organizationId, payload.opportunityId);

  const request = await prisma.placementRequest.create({
    data: {
      studentId:             student.id,
      organizationId,
      academicYearId:        payload.academicYearId,
      requestedDepartmentId: departmentId,   // always the student's own dept
      reason:                payload.reason,
      status:                'DRAFT',
    },
    select: REQUEST_SELECT,
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.PLACEMENT_REQUEST_CREATED,
    entityType: 'PlacementRequest',
    entityId: request.id,
    newValue: { organizationId, status: request.status },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return toResponse(request);
}

// ============================================================
// READ (own-scoped for students, all for COORDINATOR/HOD)
// ============================================================

function isManager(user) {
  return user.roles.some((r) => r === 'COORDINATOR' || r === 'HOD');
}

export async function listRequests(user, query) {
  const prisma = getPrisma();
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;

  // STUDENT: always own-scope. Any client-supplied studentId/filter is
  // overridden by the own-record scope (never silently cross-applied).
  let where = {};
  const manager = isManager(user);

  if (!manager) {
    const student = await getStudentProfile(user.id);
    where = { studentId: student.id };
  } else {
    // HOD: always scope to own department — never trust client-supplied departmentId.
    let effectiveDepartmentId = query.departmentId;
    if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
      const hodProfile = await prisma.hodProfile.findUnique({
        where: { userId: user.id },
        select: { departmentId: true, isActive: true },
      });
      if (!hodProfile || !hodProfile.isActive) {
        throw new AppError('HOD profile not found or inactive', { status: 403, code: 'FORBIDDEN' });
      }
      effectiveDepartmentId = hodProfile.departmentId;
    }

    where = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
      ...(query.organizationId ? { organizationId: query.organizationId } : {}),
      ...(effectiveDepartmentId ? { requestedDepartmentId: effectiveDepartmentId } : {}),
      ...(query.studentId ? { studentId: query.studentId } : {}),
    };
  }

  // Search: student identity (firstName/lastName/email/studentId) or
  // organization name. Applied to the collected filters regardless of role so
  // scoped users (STUDENT) still match names within their own scope.
  if (query.search && query.search.trim()) {
    const term = query.search.trim();
    where.AND = [
      ...(where.AND || []),
      {
        OR: [
          { student: { user: { firstName: { contains: term } } } },
          { student: { user: { lastName: { contains: term } } } },
          { student: { user: { email: { contains: term } } } },
          { student: { studentId: { contains: term } } },
          { organization: { name: { contains: term } } },
        ],
      },
    ];
  }

  const [items, total] = await Promise.all([
    prisma.placementRequest.findMany({
      where,
      select: REQUEST_SELECT,
      orderBy: buildSortedOrder(query.sortBy, query.sortOrder, [
        'createdAt',
        'status',
        'submittedAt',
      ]),
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.placementRequest.count({ where }),
  ]);

  return { items: items.map(toResponse), meta: getPaginationMeta(total, page, limit) };
}

export async function getRequest(id, user) {
  const prisma = getPrisma();
  const request = await prisma.placementRequest.findUnique({
    where: { id },
    select: REQUEST_SELECT,
  });
  if (!request) {
    throw new AppError('Placement request not found', { status: 404, code: 'NOT_FOUND' });
  }

  const manager = isManager(user);
  if (!manager) {
    const student = await getStudentProfile(user.id);
    if (request.studentId !== student.id) {
      throw new AppError('Placement request not found', { status: 404, code: 'NOT_FOUND' });
    }
  }

  return toResponse(request);
}

// ============================================================
// EDIT (student, own, DRAFT/SUBMITTED only)
// ============================================================

export async function editRequest(id, userId, payload, actor, req) {
  const prisma = getPrisma();
  const student = await getStudentProfile(userId);

  const existing = await prisma.placementRequest.findUnique({ where: { id } });
  if (!existing || existing.studentId !== student.id) {
    throw new AppError('Placement request not found', { status: 404, code: 'NOT_FOUND' });
  }

  if (!['DRAFT', 'SUBMITTED'].includes(existing.status)) {
    throw new AppError('Placement request can only be edited while DRAFT or SUBMITTED', {
      status: 409,
      code: 'CONFLICT',
    });
  }

  const data = {};
  if (payload.reason !== undefined) data.reason = payload.reason;
  if (payload.academicYearId !== undefined) {
    await assertAcademicYear(payload.academicYearId);
    data.academicYearId = payload.academicYearId;
  }
  if (payload.departmentId !== undefined) {
    // Ignore the client-supplied value — always enforce the student's own dept.
    await assertDepartment(student.departmentId);
    data.requestedDepartmentId = student.departmentId;
  }
  if (payload.organizationId !== undefined || payload.opportunityId !== undefined) {
    data.organizationId = await resolveOrganizationId(payload.organizationId, payload.opportunityId);
  }

  const updated = await prisma.placementRequest.update({
    where: { id },
    data,
    select: REQUEST_SELECT,
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.PLACEMENT_REQUEST_UPDATED,
    entityType: 'PlacementRequest',
    entityId: updated.id,
    oldValue: { status: existing.status },
    newValue: { status: updated.status },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return toResponse(updated);
}

// ============================================================
// CONTROLLED TRANSITIONS (explicit service actions)
// ============================================================

async function transition(resourceId, action, { studentId = null, manager = false }, req, auditUserId, extraData = {}) {
  const prisma = getPrisma();

  const where = studentId ? { id: resourceId, studentId } : { id: resourceId };
  const existing = await prisma.placementRequest.findUnique({ where });
  if (!existing) {
    throw new AppError('Placement request not found', { status: 404, code: 'NOT_FOUND' });
  }

  if (!manager && studentId && existing.studentId !== studentId) {
    throw new AppError('Placement request not found', { status: 404, code: 'NOT_FOUND' });
  }

  assertValidTransition(existing.status, action);

  const data = { status: ALLOWED_TRANSITIONS[action].to };
  if (action === 'SUBMIT') data.submittedAt = new Date();
  if (action === 'START_REVIEW' || action === 'APPROVE' || action === 'REJECT') {
    data.reviewedAt = new Date();
    data.reviewedByUserId = auditUserId;
  }
  if (action === 'REJECT') data.rejectionReason = extraData.rejectionReason;

  const updated = await prisma.placementRequest.update({
    where: { id: resourceId },
    data,
    select: REQUEST_SELECT,
  });

  const actionMap = {
    SUBMIT: AuditAction.PLACEMENT_REQUEST_SUBMITTED,
    START_REVIEW: AuditAction.PLACEMENT_REQUEST_REVIEW_STARTED,
    APPROVE: AuditAction.PLACEMENT_REQUEST_APPROVED,
    REJECT: AuditAction.PLACEMENT_REQUEST_REJECTED,
    CANCEL: AuditAction.PLACEMENT_REQUEST_CANCELLED,
  };

  await writeAuditLog({
    userId: auditUserId,
    action: actionMap[action],
    entityType: 'PlacementRequest',
    entityId: updated.id,
    oldValue: { status: existing.status },
    newValue: { status: updated.status, ...(extraData.rejectionReason ? { rejectionReason: extraData.rejectionReason } : {}) },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return toResponse(updated);
}

export async function submitRequest(id, userId, req) {
  const student = await getStudentProfile(userId);
  const updated = await transition(id, 'SUBMIT', { studentId: student.id }, req, userId);
  await notifyPlacementRequestSubmitted(id);
  return updated;
}

export async function cancelRequest(id, user, req, reason) {
  const prisma = getPrisma();
  const manager = isManager(user);

  const request = await prisma.placementRequest.findUnique({ where: { id } });
  if (!request) {
    throw new AppError('Placement request not found', { status: 404, code: 'NOT_FOUND' });
  }

  if (!manager) {
    const student = await getStudentProfile(user.id);
    if (request.studentId !== student.id) {
      throw new AppError('Placement request not found', { status: 404, code: 'NOT_FOUND' });
    }
    return transition(id, 'CANCEL', { studentId: student.id, manager: false }, req, user.id, {
      reason,
    });
  }

  return transition(id, 'CANCEL', { manager: true }, req, user.id, { reason });
}

export async function startReviewRequest(id, user, req) {
  return transition(id, 'START_REVIEW', { manager: true }, req, user.id);
}

export async function approveRequest(id, user, req) {
  const updated = await transition(id, 'APPROVE', { manager: true }, req, user.id);
  // NOTE (Stage 08): approving an APPROVED request does NOT create a Placement.
  // Placement lifecycle creation belongs to a later stage (workflows.md §3 says
  // it "may" create one; per Stage 08 scope it is deferred).
  await notifyPlacementRequestApproved(id);
  return updated;
}

export async function rejectRequest(id, user, req, rejectionReason) {
  const updated = await transition(id, 'REJECT', { manager: true }, req, user.id, { rejectionReason });
  await notifyPlacementRequestRejected(id, rejectionReason);
  return updated;
}

export default {
  createRequest,
  listRequests,
  getRequest,
  editRequest,
  submitRequest,
  cancelRequest,
  startReviewRequest,
  approveRequest,
  rejectRequest,
};