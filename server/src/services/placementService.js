import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import {
  getCompanySupervisorProfileForUser,
  assertHodDepartmentScope,
  isManager,
  resolvePlacementAccess,
} from './stage12Scopes.js';

/**
 * Placement service — central internship lifecycle.
 *
 * PlacementRequest is the student's proposal.
 * Placement is the actual confirmed internship relationship.
 *
 * Status transitions follow workflows.md §2 exactly.
 * Every transition creates an immutable PlacementStatusHistory record.
 */

// ============================================================
// SELECT SHAPES
// ============================================================

const PLACEMENT_DETAIL_SELECT = {
  id: true,
  studentId: true,
  organizationId: true,
  academicYearId: true,
  semesterId: true,
  departmentId: true,
  companySupervisorId: true,
  opportunityId: true,
  startDate: true,
  expectedEndDate: true,
  actualEndDate: true,
  status: true,
  placementSource: true,
  approvedAt: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
  student: {
    select: {
      id: true,
      studentId: true,
      user: { select: { id: true, firstName: true, lastName: true, email: true } },
      department: { select: { id: true, name: true, code: true } },
    },
  },
  organization: { select: { id: true, name: true, organizationType: true, city: true, isActive: true } },
  academicYear: { select: { id: true, name: true, isActive: true } },
  department: { select: { id: true, name: true, code: true } },
  companySupervisor: {
    select: {
      id: true,
      user: { select: { id: true, firstName: true, lastName: true, email: true } },
      jobTitle: true,
    },
  },
  opportunity: { select: { id: true, title: true, startDate: true, endDate: true } },
};

const PLACEMENT_LIST_SELECT = {
  id: true,
  studentId: true,
  organizationId: true,
  academicYearId: true,
  semesterId: true,
  departmentId: true,
  companySupervisorId: true,
  opportunityId: true,
  startDate: true,
  expectedEndDate: true,
  actualEndDate: true,
  status: true,
  placementSource: true,
  approvedAt: true,
  completedAt: true,
  createdAt: true,
  updatedAt: true,
  organization: { select: { id: true, name: true } },
  student: {
    select: {
      id: true,
      studentId: true,
      user: { select: { firstName: true, lastName: true } },
    },
  },
  academicYear: { select: { id: true, name: true } },
  department: { select: { id: true, name: true, code: true } },
};

// ============================================================
// STATUS TRANSITIONS (workflows.md §2)
// ============================================================

const ALLOWED_TRANSITIONS = {
  DRAFT:            ['REQUESTED', 'CANCELLED'],
  REQUESTED:        ['UNDER_REVIEW', 'CANCELLED', 'WITHDRAWN'],
  UNDER_REVIEW:     ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED:         ['LETTER_GENERATED', 'CANCELLED'],
  LETTER_GENERATED: ['COMPANY_ACCEPTED', 'CANCELLED'],
  COMPANY_ACCEPTED: ['ACTIVE', 'CANCELLED'],
  ACTIVE:           ['COMPLETED', 'TRANSFERRED', 'FAILED', 'CANCELLED'],
  COMPLETED:        [],
  REJECTED:         [],
  CANCELLED:        [],
  TRANSFERRED:      [],
  WITHDRAWN:        [],
  FAILED:           [],
};

function assertValidTransition(fromStatus, toStatus) {
  const allowed = ALLOWED_TRANSITIONS[fromStatus];
  if (!allowed || !allowed.includes(toStatus)) {
    throw new AppError(
      `Invalid status transition from ${fromStatus} to ${toStatus}`,
      { status: 409, code: 'CONFLICT' }
    );
  }
}

// Acceptance-dependent states. These are owned by the acceptance pipeline
// (upload → review → verify → activate); the generic status endpoint must not
// be able to walk a placement into them without a verified acceptance letter.
const ACCEPTANCE_GATED_STATUSES = ['COMPANY_ACCEPTED', 'ACTIVE'];

async function assertAcceptanceVerifiedForTransition(prisma, placementId, toStatus) {
  if (!ACCEPTANCE_GATED_STATUSES.includes(toStatus)) return;

  const verified = await prisma.document.findFirst({
    where: { placementId, type: 'ACCEPTANCE_LETTER', status: 'VERIFIED' },
    select: { id: true },
  });
  if (verified) return;

  throw new AppError(
    `Cannot move placement to ${toStatus} without a verified acceptance letter. ` +
    'Use the acceptance upload, review and verification endpoints.',
    { status: 409, code: 'CONFLICT' }
  );
}

// ============================================================
// HELPERS
// ============================================================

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

async function assertPlacement(id) {
  const prisma = getPrisma();
  const placement = await prisma.placement.findUnique({
    where: { id },
    select: PLACEMENT_DETAIL_SELECT,
  });
  if (!placement) {
    throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  }
  return placement;
}

async function assertActivePlacementForStudent(studentId, excludePlacementId = null) {
  const prisma = getPrisma();
  const where = {
    studentId,
    status: { notIn: ['COMPLETED', 'REJECTED', 'CANCELLED', 'WITHDRAWN', 'FAILED'] },
  };
  if (excludePlacementId) {
    where.id = { not: excludePlacementId };
  }
  const count = await prisma.placement.count({ where });
  if (count > 0) {
    throw new AppError(
      'Student already has an active placement. Complete or cancel the existing placement first.',
      { status: 409, code: 'CONFLICT' }
    );
  }
}

function toPlacementResponse(p) {
  return {
    id: p.id,
    studentId: p.studentId,
    organizationId: p.organizationId,
    academicYearId: p.academicYearId,
    semesterId: p.semesterId,
    departmentId: p.departmentId,
    companySupervisorId: p.companySupervisorId,
    opportunityId: p.opportunityId,
    startDate: p.startDate,
    expectedEndDate: p.expectedEndDate,
    actualEndDate: p.actualEndDate,
    status: p.status,
    placementSource: p.placementSource,
    approvedAt: p.approvedAt,
    completedAt: p.completedAt,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    ...(p.student ? { student: p.student } : {}),
    ...(p.organization ? { organization: p.organization } : {}),
    ...(p.academicYear ? { academicYear: p.academicYear } : {}),
    ...(p.department ? { department: p.department } : {}),
    ...(p.companySupervisor ? { companySupervisor: p.companySupervisor } : {}),
    ...(p.opportunity ? { opportunity: p.opportunity } : {}),
  };
}

// ============================================================
// CREATE (direct — coordinator provides references)
// ============================================================

export async function createPlacement(payload, actor, req) {
  const prisma = getPrisma();

  const [student, organization, academicYear, department] = await Promise.all([
    prisma.studentProfile.findUnique({ where: { id: payload.studentId } }),
    prisma.organization.findUnique({ where: { id: payload.organizationId } }),
    prisma.academicYear.findUnique({ where: { id: payload.academicYearId } }),
    prisma.department.findUnique({ where: { id: payload.departmentId } }),
  ]);

  if (!student) throw new AppError('Student not found', { status: 404, code: 'NOT_FOUND' });
  if (!organization || !organization.isActive) {
    throw new AppError('Organization not found or inactive', { status: 404, code: 'NOT_FOUND' });
  }
  if (!academicYear) throw new AppError('Academic year not found', { status: 404, code: 'NOT_FOUND' });
  if (!department || !department.isActive) {
    throw new AppError('Department not found or inactive', { status: 404, code: 'NOT_FOUND' });
  }

  // HOD (non-coordinator) may only create placements in their own department.
  if (actor.roles.includes('HOD') && !actor.roles.includes('COORDINATOR')) {
    await assertHodDepartmentScope(actor, payload.departmentId);
  }

  if (payload.semesterId) {
    const sem = await prisma.semester.findUnique({ where: { id: payload.semesterId } });
    if (!sem) throw new AppError('Semester not found', { status: 404, code: 'NOT_FOUND' });
  }

  if (payload.companySupervisorId) {
    const cs = await prisma.companySupervisorProfile.findUnique({
      where: { id: payload.companySupervisorId },
    });
    if (!cs) throw new AppError('Company supervisor not found', { status: 404, code: 'NOT_FOUND' });
  }

  if (payload.opportunityId) {
    const opp = await prisma.internshipOpportunity.findUnique({
      where: { id: payload.opportunityId },
    });
    if (!opp) throw new AppError('Opportunity not found', { status: 404, code: 'NOT_FOUND' });
  }

  await assertActivePlacementForStudent(student.id);

  const startDate = new Date(payload.startDate);
  const expectedEndDate = new Date(payload.expectedEndDate);
  if (expectedEndDate <= startDate) {
    throw new AppError('expectedEndDate must be after startDate', { status: 422, code: 'UNPROCESSABLE' });
  }

  const placementSource = payload.opportunityId ? 'OPPORTUNITY' : 'STUDENT_FOUND';

  const result = await prisma.$transaction(async (tx) => {
    const placement = await tx.placement.create({
      data: {
        studentId: student.id,
        organizationId: payload.organizationId,
        academicYearId: payload.academicYearId,
        semesterId: payload.semesterId || null,
        departmentId: payload.departmentId,
        companySupervisorId: payload.companySupervisorId || null,
        opportunityId: payload.opportunityId || null,
        startDate,
        expectedEndDate,
        status: 'DRAFT',
        placementSource,
      },
      select: PLACEMENT_DETAIL_SELECT,
    });

    await tx.placementStatusHistory.create({
      data: {
        placementId: placement.id,
        fromStatus: null,
        toStatus: 'DRAFT',
        changedByUserId: actor.id,
        reason: 'Placement created',
      },
    });

    return placement;
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.PLACEMENT_CREATED,
    entityType: 'Placement',
    entityId: result.id,
    newValue: { studentId: student.id, organizationId: payload.organizationId, status: 'DRAFT' },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return toPlacementResponse(result);
}

// ============================================================
// CREATE FROM APPROVED REQUEST
// ============================================================

export async function createPlacementFromRequest(payload, actor, req) {
  const prisma = getPrisma();

  const request = await prisma.placementRequest.findUnique({
    where: { id: payload.placementRequestId },
    include: {
      student: {
        select: {
          id: true,
          studentId: true,
          userId: true,
          user: { select: { id: true, firstName: true, lastName: true } },
        },
      },
      organization: { select: { id: true, name: true, isActive: true } },
      academicYear: { select: { id: true, name: true } },
      requestedDepartment: { select: { id: true, name: true, code: true, isActive: true } },
    },
  });

  if (!request) {
    throw new AppError('Placement request not found', { status: 404, code: 'NOT_FOUND' });
  }

  if (request.status !== 'APPROVED') {
    throw new AppError(
      'Only approved placement requests can create a placement',
      { status: 409, code: 'CONFLICT' }
    );
  }

  // HOD (non-coordinator) may only realize requests for their own department.
  if (actor.roles.includes('HOD') && !actor.roles.includes('COORDINATOR')) {
    await assertHodDepartmentScope(actor, request.requestedDepartmentId);
  }

  if (!request.organization || !request.organization.isActive) {
    throw new AppError('Organization is no longer available', { status: 409, code: 'CONFLICT' });
  }

  if (!request.requestedDepartment || !request.requestedDepartment.isActive) {
    throw new AppError('Department is no longer available', { status: 409, code: 'CONFLICT' });
  }

  await assertActivePlacementForStudent(request.student.id);

  const startDate = payload.startDate
    ? new Date(payload.startDate)
    : new Date();
  const expectedEndDate = payload.expectedEndDate
    ? new Date(payload.expectedEndDate)
    : new Date(startDate.getTime() + 120 * 24 * 60 * 60 * 1000);

  if (expectedEndDate <= startDate) {
    throw new AppError('expectedEndDate must be after startDate', { status: 422, code: 'UNPROCESSABLE' });
  }

  const placementSource = request.opportunityId ? 'OPPORTUNITY' : 'STUDENT_FOUND';

  const result = await prisma.$transaction(async (tx) => {
    const placement = await tx.placement.create({
      data: {
        studentId: request.studentId,
        organizationId: request.organizationId,
        academicYearId: request.academicYearId,
        departmentId: request.requestedDepartmentId,
        opportunityId: request.opportunityId || null,
        startDate,
        expectedEndDate,
        status: 'REQUESTED',
        placementSource,
      },
      select: PLACEMENT_DETAIL_SELECT,
    });

    await tx.placementStatusHistory.create({
      data: {
        placementId: placement.id,
        fromStatus: null,
        toStatus: 'REQUESTED',
        changedByUserId: actor.id,
        reason: `Created from approved placement request ${request.id}`,
      },
    });

    return placement;
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.PLACEMENT_CREATED,
    entityType: 'Placement',
    entityId: result.id,
    newValue: {
      studentId: request.studentId,
      organizationId: request.organizationId,
      placementRequestId: request.id,
      status: 'REQUESTED',
    },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return toPlacementResponse(result);
}

// ============================================================
// LIST (role-scoped)
// ============================================================

export async function listPlacements(user, query) {
  const prisma = getPrisma();
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;

  let where = {};

  if (user.roles.includes('STUDENT') && !isManager(user)) {
    // STUDENT: only their own placements
    const student = await getStudentProfile(user.id);
    where.studentId = student.id;
  } else if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    // COMPANY_SUPERVISOR: only placements within their own organization.
    // (Previously CS fell through with `where = {}` and saw every placement.)
    const profile = await getCompanySupervisorProfileForUser(user.id);
    where.organizationId = profile.organizationId;
  } else if (user.roles.includes('ACADEMIC_SUPERVISOR') && !isManager(user)) {
    // ACADEMIC_SUPERVISOR: only placements of students assigned to them
    // Look up their AcademicSupervisorProfile first
    const supervisorProfile = await prisma.academicSupervisorProfile.findFirst({
      where: { userId: user.id, isActive: true },
      select: { id: true },
    });
    if (!supervisorProfile) {
      return { items: [], meta: getPaginationMeta(0, page, limit) };
    }
    // Get all approved assignments for this supervisor
    const assignments = await prisma.supervisorAssignment.findMany({
      where: {
        academicSupervisorId: supervisorProfile.id,
        status: 'APPROVED',
      },
      select: { placementId: true },
    });
    const placementIds = assignments.map((a) => a.placementId);
    if (placementIds.length === 0) {
      return { items: [], meta: getPaginationMeta(0, page, limit) };
    }
    where.id = { in: placementIds };
  } else if (isManager(user)) {
    // HOD: always scope to own department — never trust client-supplied departmentId alone.
    let effectiveDepartmentId = query.departmentId;
    if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
      const hodProfile = await prisma.hodProfile.findUnique({
        where: { userId: user.id },
        select: { departmentId: true, isActive: true },
      });
      if (!hodProfile || !hodProfile.isActive) {
        throw new AppError('HOD profile not found or inactive', { status: 403, code: 'FORBIDDEN' });
      }
      effectiveDepartmentId = hodProfile.departmentId; // override — cannot be widened
    }

    where = {
      ...(query.studentId ? { studentId: query.studentId } : {}),
      ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
      ...(query.semesterId ? { semesterId: query.semesterId } : {}),
      ...(effectiveDepartmentId ? { departmentId: effectiveDepartmentId } : {}),
      ...(query.organizationId ? { organizationId: query.organizationId } : {}),
      ...(query.companySupervisorId ? { companySupervisorId: query.companySupervisorId } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.placementSource ? { placementSource: query.placementSource } : {}),
    };

    if (query.dateFrom || query.dateTo) {
      where.startDate = {};
      if (query.dateFrom) where.startDate.gte = new Date(query.dateFrom);
      if (query.dateTo) where.startDate.lte = new Date(query.dateTo);
    }
  }

  // Status narrowing applies uniformly across roles. `statuses` (comma-
  // separated list) takes precedence over the single `status`. For scoped
  // non-manager roles (STUDENT/AS) these filters can only NARROW the role
  // scope — they are ANDed onto the role-enforced `where`.
  if (query.statuses && query.statuses.length) {
    where.status = { in: query.statuses };
  } else if (query.status) {
    where.status = query.status;
  }

  // Search: student identity (firstName/lastName/email/studentId) or
  // organization name. Applied to the collected filters regardless of role
  // so scoped users (STUDENT/AS/HOD) still match names within their scope.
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
    prisma.placement.findMany({
      where,
      select: PLACEMENT_LIST_SELECT,
      orderBy: buildSortedOrder(query.sortBy, query.sortOrder, [
        'startDate', 'expectedEndDate', 'status', 'createdAt',
      ]),
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.placement.count({ where }),
  ]);

  return { items: items.map(toPlacementResponse), meta: getPaginationMeta(total, page, limit) };
}

// ============================================================
// GET DETAIL
// ============================================================

export async function getPlacement(id, user) {
  const placement = await assertPlacement(id);
  // Enforce role scope (COORD all, HOD dept, STUDENT own, CS org, AS assignment).
  await resolvePlacementAccess(user, id);
  return toPlacementResponse(placement);
}

// ============================================================
// UPDATE (non-status fields)
// ============================================================

export async function updatePlacement(id, payload, actor, req) {
  const prisma = getPrisma();
  const existing = await prisma.placement.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  }

  // HOD (non-coordinator) may only update placements in their own department.
  if (actor.roles.includes('HOD') && !actor.roles.includes('COORDINATOR')) {
    await assertHodDepartmentScope(actor, existing.departmentId);
  }

  const data = {};
  if (payload.semesterId !== undefined) data.semesterId = payload.semesterId;
  if (payload.companySupervisorId !== undefined) data.companySupervisorId = payload.companySupervisorId;
  if (payload.startDate !== undefined) data.startDate = new Date(payload.startDate);
  if (payload.expectedEndDate !== undefined) data.expectedEndDate = new Date(payload.expectedEndDate);

  const updated = await prisma.placement.update({
    where: { id },
    data,
    select: PLACEMENT_DETAIL_SELECT,
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.PLACEMENT_UPDATED,
    entityType: 'Placement',
    entityId: id,
    oldValue: { startDate: existing.startDate, expectedEndDate: existing.expectedEndDate },
    newValue: { startDate: updated.startDate, expectedEndDate: updated.expectedEndDate },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return toPlacementResponse(updated);
}

// ============================================================
// STATUS TRANSITION
// ============================================================

export async function transitionStatus(id, toStatus, reason, actor, req) {
  const prisma = getPrisma();

  const placement = await prisma.placement.findUnique({ where: { id } });
  if (!placement) {
    throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  }

  // HOD (non-coordinator) may only transition placements in their own department.
  if (actor.roles.includes('HOD') && !actor.roles.includes('COORDINATOR')) {
    await assertHodDepartmentScope(actor, placement.departmentId);
  }

  assertValidTransition(placement.status, toStatus);
  await assertAcceptanceVerifiedForTransition(prisma, id, toStatus);

  const data = { status: toStatus };
  if (toStatus === 'APPROVED') data.approvedAt = new Date();
  if (toStatus === 'COMPLETED') data.completedAt = new Date();
  if (toStatus === 'ACTIVE') data.approvedAt = placement.approvedAt || new Date();

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.placement.update({
      where: { id },
      data,
      select: PLACEMENT_DETAIL_SELECT,
    });

    await tx.placementStatusHistory.create({
      data: {
        placementId: id,
        fromStatus: placement.status,
        toStatus,
        changedByUserId: actor.id,
        reason: reason || null,
      },
    });

    return updated;
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.PLACEMENT_STATUS_CHANGE,
    entityType: 'Placement',
    entityId: id,
    oldValue: { status: placement.status },
    newValue: { status: toStatus, reason: reason || null },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return toPlacementResponse(result);
}

// ============================================================
// STATUS HISTORY
// ============================================================

export async function getStatusHistory(placementId, user) {
  const prisma = getPrisma();

  // Enforce role scope (COORD all, HOD dept, STUDENT own, CS org, AS assignment).
  await resolvePlacementAccess(user, placementId);

  const history = await prisma.placementStatusHistory.findMany({
    where: { placementId },
    select: {
      id: true,
      placementId: true,
      fromStatus: true,
      toStatus: true,
      changedByUserId: true,
      reason: true,
      changedAt: true,
      changedBy: { select: { id: true, firstName: true, lastName: true } },
    },
    orderBy: { changedAt: 'asc' },
  });

  return history;
}

export default {
  createPlacement,
  createPlacementFromRequest,
  listPlacements,
  getPlacement,
  updatePlacement,
  transitionStatus,
  getStatusHistory,
};
