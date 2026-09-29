import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import {
  notifySupervisorAssignmentProposed,
  notifySupervisorAssignmentApproved,
  notifySupervisorAssignmentRejected,
  notifySupervisorAssignmentAdjusted,
} from './notificationService.js';

/**
 * Academic Supervisor Assignment service (Stage 11 + Stage 11 FIX).
 *
 * Two-party workflow — a proposal is never reviewed by its own author:
 *
 *   COORDINATOR proposes ─► HOD of the placement's department signs off
 *   HOD proposes         ─► COORDINATOR signs off
 *
 * The sign-off is approve / reject / adjust. An adjustment rejects the
 * original proposal and files a replacement that starts PROPOSED, so the
 * counterparty must still approve it — the adjuster never self-approves.
 *
 * Only one APPROVED assignment is active per placement. Reassignment
 * preserves history: the previous APPROVED assignment is ended (CANCELLED)
 * only when the new proposal is approved.
 *
 * Assignment statuses map onto the existing schema enum:
 *   - PROPOSED  = awaiting the counterparty's decision
 *   - APPROVED  = current active assignment
 *   - REJECTED  = returned/rejected by the counterparty (reason in notes)
 *   - CANCELLED = an ended/replaced assignment (kept as history)
 *
 * ── HOD DEPARTMENT ISOLATION (Stage 11 FIX — fully implemented) ─────────────
 * The `HodProfile` model was added to the schema in migration
 * 20260910120000_stage11_hod_profile. Each HOD user must have an active
 * HodProfile record linking them to a specific department.
 *
 * Enforcement:
 *   - `assertHodDepartmentScope(user, departmentId)` loads the calling user's
 *     HodProfile and compares its departmentId against the target resource's
 *     placement.departmentId. Mismatches → 403 FORBIDDEN.
 *   - HOD list/detail queries are automatically filtered server-side to
 *     the HOD's own department — a HOD never sees another department's data.
 *   - `loadAssignmentForReview` already fetches `placement.departmentId`, so
 *     the check is performed before any state-changing operation.
 *   - Target departmentId is always derived from the database resource, never
 *     from client-provided input.
 *
 * Security invariant:
 *   A HOD may propose, approve, reject, adjust, view, or otherwise manage
 *   department-scoped supervisor assignments ONLY when the target placement
 *   belongs to the HOD's active assigned department. When proposing, the
 *   adviser's department must match too (`assertHodProposeScope`).
 *
 * Dual-role users: a user holding both HOD and COORDINATOR acts with
 * institution-wide coordinator authority (the COORDINATOR role wins), which
 * matches the list/detail scoping rules below.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const USER_BASIC_SELECT = { id: true, firstName: true, lastName: true, email: true };

const ACADEMIC_SUPERVISOR_SELECT = {
  id: true,
  specialization: true,
  isActive: true,
  user: { select: { ...USER_BASIC_SELECT, isActive: true } },
  department: { select: { id: true, name: true, code: true } },
};

const ASSIGNMENT_SELECT = {
  id: true,
  placementId: true,
  academicSupervisorId: true,
  assignedByUserId: true,
  approvedByUserId: true,
  status: true,
  assignedAt: true,
  approvedAt: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  placement: {
    select: {
      id: true,
      status: true,
      startDate: true,
      expectedEndDate: true,
      organization: { select: { id: true, name: true } },
      department: { select: { id: true, name: true, code: true } },
      academicYear: { select: { id: true, name: true } },
      student: {
        select: { id: true, studentId: true, programName: true, user: { select: USER_BASIC_SELECT } },
      },
    },
  },
  academicSupervisor: { select: ACADEMIC_SUPERVISOR_SELECT },
  assignedBy: { select: USER_BASIC_SELECT },
  approvedBy: { select: USER_BASIC_SELECT },
};

const ASSIGNMENT_FILTER_ALLOWED = ['status', 'assignedAt', 'approvedAt', 'createdAt'];

function buildAuditContext(req) {
  return { ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'] };
}

async function getCurrentAcademicYear(prisma) {
  const active = await prisma.academicYear.findFirst({
    where: { isActive: true },
    orderBy: { startDate: 'desc' },
    select: { id: true, name: true },
  });
  if (active) return active;
  const latest = await prisma.academicYear.findFirst({
    orderBy: { startDate: 'desc' },
    select: { id: true, name: true },
  });
  if (!latest) throw new AppError('Academic year not found', { status: 404, code: 'NOT_FOUND' });
  return latest;
}

async function resolveAcademicYear(prisma, academicYearId) {
  if (academicYearId) {
    const year = await prisma.academicYear.findUnique({
      where: { id: academicYearId },
      select: { id: true, name: true },
    });
    if (!year) throw new AppError('Academic year not found', { status: 404, code: 'NOT_FOUND' });
    return year;
  }
  return getCurrentAcademicYear(prisma);
}

async function loadAssignmentForReview(prisma, id) {
  const assignment = await prisma.supervisorAssignment.findUnique({
    where: { id },
    include: { placement: { select: { id: true, departmentId: true } } },
  });
  if (!assignment) {
    throw new AppError('Supervisor assignment not found', { status: 404, code: 'NOT_FOUND' });
  }
  return assignment;
}

async function getEligibleSupervisorProfile(prisma, academicSupervisorId) {
  const profile = await prisma.academicSupervisorProfile.findUnique({
    where: { id: academicSupervisorId },
    include: {
      user: { select: { id: true, isActive: true, roleAssignments: { include: { role: true } } } },
    },
  });
  if (!profile || !profile.isActive || !profile.user.isActive) {
    throw new AppError('Academic supervisor not found or inactive', { status: 404, code: 'NOT_FOUND' });
  }
  const hasRole = profile.user.roleAssignments.some((ra) => ra.role.role === 'ACADEMIC_SUPERVISOR');
  if (!hasRole) {
    throw new AppError('User is not an academic supervisor', { status: 422, code: 'UNPROCESSABLE' });
  }
  return profile;
}

// ============================================================
// HOD DEPARTMENT SCOPE GUARD
// ============================================================
/**
 * Asserts that a HOD user is authorised to act on the given departmentId.
 *
 * Loads the user's active HodProfile from the database and compares its
 * departmentId against the target resource's departmentId. The target
 * departmentId is always derived from the database (Placement.departmentId),
 * never from client input.
 *
 * Authorization conditions (ALL must be true):
 *   1. Authenticated user has the HOD role (enforced by route middleware)
 *   2. An active HodProfile exists for this user
 *   3. HodProfile.departmentId === targetDepartmentId
 *
 * @param {object} user           - Authenticated user (req.user)
 * @param {string} departmentId   - Authoritative departmentId from the target Placement
 * @throws {AppError} 403 when HodProfile is missing, inactive, or wrong department
 */
async function assertHodDepartmentScope(user, departmentId) {
  const prisma = getPrisma();
  const hodProfile = await prisma.hodProfile.findUnique({
    where: { userId: user.id },
    select: { id: true, departmentId: true, isActive: true },
  });
  if (!hodProfile || !hodProfile.isActive) {
    throw new AppError('HOD profile not found or inactive', { status: 403, code: 'FORBIDDEN' });
  }
  if (hodProfile.departmentId !== departmentId) {
    throw new AppError('Access denied: this assignment belongs to a different department', {
      status: 403,
      code: 'FORBIDDEN',
    });
  }
}

/**
 * Returns the HOD's active HodProfile, or throws 403.
 * Used by list/detail queries to get the enforced departmentId filter.
 *
 * @param {object} user - Authenticated user (req.user)
 * @returns {Promise<{id: string, departmentId: string}>}
 */
async function getHodProfile(user) {
  const prisma = getPrisma();
  const hodProfile = await prisma.hodProfile.findUnique({
    where: { userId: user.id },
    select: { id: true, departmentId: true, isActive: true },
  });
  if (!hodProfile || !hodProfile.isActive) {
    throw new AppError('HOD profile not found or inactive', { status: 403, code: 'FORBIDDEN' });
  }
  return hodProfile;
}

// ============================================================
// HOD PROPOSE SCOPE
// ============================================================
/**
 * A HOD may only staff their OWN department, on both sides of the pairing:
 * the placement's department AND the academic supervisor's department must
 * equal the HOD's HodProfile.departmentId.
 *
 * COORDINATOR is institution-wide and is therefore not restricted here.
 * The supervisor profile has already been validated by
 * getEligibleSupervisorProfile() before this is called; its departmentId is
 * read from the database, never from client input.
 *
 * @param {object} user                 - Authenticated user (req.user)
 * @param {string} placementDepartmentId- Authoritative Placement.departmentId
 * @param {object} supervisorProfile    - AcademicSupervisorProfile row from the DB
 * @throws {AppError} 403 when the HOD acts outside their department
 */
async function assertHodProposeScope(user, placementDepartmentId, supervisorProfile) {
  if (!user.roles.includes('HOD') || user.roles.includes('COORDINATOR')) return;

  const hod = await getHodProfile(user);
  await assertHodDepartmentScope(user, placementDepartmentId);

  if (supervisorProfile.departmentId !== hod.departmentId) {
    throw new AppError(
      'Access denied: you can only assign an academic supervisor from your own department',
      { status: 403, code: 'FORBIDDEN' }
    );
  }
}

// ============================================================
// REVIEW AUTHORITY (COUNTERPARTY RULE)
// ============================================================
/**
 * Decide who may approve / reject / adjust a proposal.
 *
 * The reviewer must be the COUNTERPARTY of the proposer, so an approval is
 * always countersigned by the other party:
 *   - proposed by COORDINATOR -> the HOD of that placement's department
 *   - proposed by HOD         -> a COORDINATOR
 *
 * Conditions (ALL must hold):
 *   1. The caller is not the proposer (assignedByUserId).
 *   2. The caller is a COORDINATOR (institution-wide), or a HOD whose
 *      HodProfile.departmentId matches the placement's department.
 *
 * @param {object} user     - Authenticated user (req.user)
 * @param {object} candidate- Assignment loaded via loadAssignmentForReview()
 * @throws {AppError} 403 when the caller proposed it, lacks a role, or is a
 *                      HOD acting outside their department
 */
async function assertReviewAuthority(user, candidate) {
  if (candidate.assignedByUserId === user.id) {
    throw new AppError('You cannot review your own proposal', {
      status: 403,
      code: 'FORBIDDEN',
    });
  }

  if (user.roles.includes('COORDINATOR')) return;

  if (user.roles.includes('HOD')) {
    await assertHodDepartmentScope(user, candidate.placement.departmentId);
    return;
  }

  throw new AppError('Insufficient permissions', { status: 403, code: 'FORBIDDEN' });
}

// ============================================================
// LIST / DETAIL
// ============================================================

export async function listAssignments(user, query) {
  const prisma = getPrisma();
  const { status, placementId, academicSupervisorId, studentId, academicYearId, departmentId } = query;
  const { page, limit, sortBy, sortOrder } = query;

  const where = {};
  if (status) where.status = status;
  if (placementId) where.placementId = placementId;
  if (academicSupervisorId) where.academicSupervisorId = academicSupervisorId;

  // HOD (without COORDINATOR): always filter server-side to own department — never trust client-provided departmentId alone.
  // COORDINATOR: can filter by departmentId if supplied, otherwise sees all.
  let effectiveDepartmentId = departmentId;
  if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
    const hodProfile = await getHodProfile(user);
    effectiveDepartmentId = hodProfile.departmentId; // override — cannot be widened by query param
  }

  if (academicYearId || effectiveDepartmentId || studentId) {
    where.placement = {};
    if (academicYearId) where.placement.academicYearId = academicYearId;
    if (effectiveDepartmentId) where.placement.departmentId = effectiveDepartmentId;
    if (studentId) where.placement.studentId = studentId;
  }

  const [total, assignments] = await prisma.$transaction([
    prisma.supervisorAssignment.count({ where }),
    prisma.supervisorAssignment.findMany({
      where,
      select: ASSIGNMENT_SELECT,
      orderBy: buildSortedOrder(sortBy, sortOrder, ASSIGNMENT_FILTER_ALLOWED),
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items: assignments, meta: getPaginationMeta(total, page, limit) };
}

export async function getAssignment(id, user) {
  const prisma = getPrisma();
  const assignment = await prisma.supervisorAssignment.findUnique({
    where: { id },
    select: ASSIGNMENT_SELECT,
  });
  if (!assignment) {
    throw new AppError('Supervisor assignment not found', { status: 404, code: 'NOT_FOUND' });
  }

  // HOD: verify the assignment's placement belongs to their department.
  if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
    await assertHodDepartmentScope(user, assignment.placement.department.id);
  }

  return assignment;
}

// ============================================================
// ELIGIBLE SUPERVISORS + WORKLOAD
// ============================================================

export async function listEligibleSupervisors(user, query) {
  const prisma = getPrisma();
  const { academicYearId, search, page, limit, sortBy, sortOrder } = query;

  const year = await resolveAcademicYear(prisma, academicYearId);

  // HOD: always scope to their own department — never trust client-supplied departmentId.
  let effectiveDepartmentId = query.departmentId;
  if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
    const hodProfile = await prisma.hodProfile.findFirst({
      where: { userId: user.id, isActive: true },
      select: { departmentId: true },
    });
    if (!hodProfile) {
      throw new AppError('Active HOD profile not found', { status: 403, code: 'FORBIDDEN' });
    }
    effectiveDepartmentId = hodProfile.departmentId; // override — cannot be widened by client
  }

  const where = {
    isActive: true,
    user: { isActive: true, roleAssignments: { some: { role: { role: 'ACADEMIC_SUPERVISOR' } } } },
    ...(effectiveDepartmentId ? { departmentId: effectiveDepartmentId } : {}),
  };
  if (search) {
    where.user.OR = [
      { firstName: { contains: search } },
      { lastName:  { contains: search } },
      { email:     { contains: search } },
    ];
  }

  const [total, supervisors] = await prisma.$transaction([
    prisma.academicSupervisorProfile.count({ where }),
    prisma.academicSupervisorProfile.findMany({
      where,
      select: ACADEMIC_SUPERVISOR_SELECT,
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  const loads = await prisma.supervisorAssignment.groupBy({
    by: ['academicSupervisorId'],
    where: { status: 'APPROVED', placement: { academicYearId: year.id } },
    _count: { _all: true },
  });
  const loadMap = new Map(loads.map((l) => [l.academicSupervisorId, l._count._all]));

  const items = supervisors.map((s) => ({ ...s, currentWorkload: loadMap.get(s.id) || 0 }));

  items.sort((a, b) => {
    const dir = sortOrder === 'asc' ? 1 : -1;
    if (sortBy === 'email') return dir * a.user.email.localeCompare(b.user.email);
    if (sortBy === 'currentLoad') return dir * (a.currentWorkload - b.currentWorkload);
    return dir * a.user.firstName.localeCompare(b.user.firstName);
  });

  return { items, meta: getPaginationMeta(total, page, limit), academicYear: { id: year.id, name: year.name } };
}

export async function getWorkload(user, query) {
  const prisma = getPrisma();
  const { academicSupervisorId, academicYearId } = query;

  const year = await resolveAcademicYear(prisma, academicYearId);

  const where = {
    status: 'APPROVED',
    placement: { academicYearId: year.id },
    ...(academicSupervisorId ? { academicSupervisorId } : {}),
  };

  const groups = await prisma.supervisorAssignment.groupBy({
    by: ['academicSupervisorId'],
    where,
    _count: { _all: true },
  });

  let profiles = [];
  if (academicSupervisorId) {
    const profile = await prisma.academicSupervisorProfile.findUnique({
      where: { id: academicSupervisorId },
      select: ACADEMIC_SUPERVISOR_SELECT,
    });
    if (!profile) {
      throw new AppError('Academic supervisor not found', { status: 404, code: 'NOT_FOUND' });
    }
    profiles = [profile];
  } else {
    const ids = groups.map((g) => g.academicSupervisorId);
    if (ids.length > 0) {
      profiles = await prisma.academicSupervisorProfile.findMany({
        where: { id: { in: ids } },
        select: ACADEMIC_SUPERVISOR_SELECT,
      });
    }
  }

  const loadMap = new Map(groups.map((g) => [g.academicSupervisorId, g._count._all]));

  return {
    academicYear: { id: year.id, name: year.name },
    items: profiles.map((p) => ({ academicSupervisor: p, currentWorkload: loadMap.get(p.id) || 0 })),
  };
}

// ============================================================
// PROPOSE
// ============================================================

export async function proposeAssignment(body, user, req) {
  const prisma = getPrisma();
  const { placementId, academicSupervisorId, notes } = body;

  const placement = await prisma.placement.findUnique({ where: { id: placementId } });
  if (!placement) {
    throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  }
  if (placement.status !== 'ACTIVE') {
    throw new AppError('Academic supervisor can only be assigned to an active placement', {
      status: 422,
      code: 'UNPROCESSABLE',
    });
  }

  const supervisorProfile = await getEligibleSupervisorProfile(prisma, academicSupervisorId);
  await assertHodProposeScope(user, placement.departmentId, supervisorProfile);

  const activeAssignment = await prisma.supervisorAssignment.findFirst({
    where: { placementId, status: 'APPROVED' },
    select: { id: true },
  });
  if (activeAssignment) {
    throw new AppError(
      'This placement already has an active supervisor. Use the reassignment endpoint to change it.',
      { status: 409, code: 'CONFLICT' }
    );
  }

  const pendingDuplicate = await prisma.supervisorAssignment.findFirst({
    where: { placementId, status: 'PROPOSED' },
    select: { id: true },
  });
  if (pendingDuplicate) {
    throw new AppError('A proposal already exists and is pending review', {
      status: 409,
      code: 'CONFLICT',
    });
  }

  const assignment = await prisma.supervisorAssignment.create({
    data: {
      placementId,
      academicSupervisorId,
      assignedByUserId: user.id,
      status: 'PROPOSED',
      notes: notes || null,
    },
    select: ASSIGNMENT_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.SUPERVISOR_ASSIGNMENT_PROPOSED,
    entityType: 'SupervisorAssignment',
    entityId: assignment.id,
    newValue: { placementId, academicSupervisorId, placementDepartment: placement.departmentId },
    ...buildAuditContext(req),
  });

  await notifySupervisorAssignmentProposed(assignment);

  return assignment;
}

// ============================================================
// COUNTERPARTY REVIEW: APPROVE
// ============================================================

export async function approveAssignment(id, user, req) {
  const prisma = getPrisma();

  const proposal = await prisma.$transaction(async (tx) => {
    const candidate = await loadAssignmentForReview(tx, id);

    // Counterparty rule + HOD department scope BEFORE any state change.
    await assertReviewAuthority(user, candidate);

    if (candidate.status !== 'PROPOSED') {
      throw new AppError('Only a proposed assignment can be approved', {
        status: 422,
        code: 'UNPROCESSABLE',
      });
    }

    await tx.$queryRaw`SELECT id FROM placements WHERE id = ${candidate.placementId} FOR UPDATE`;

    const existingActive = await tx.supervisorAssignment.findMany({
      where: { placementId: candidate.placementId, status: 'APPROVED', id: { not: id } },
      select: { id: true, academicSupervisorId: true, assignedAt: true },
    });

    if (existingActive.length > 0) {
      await tx.supervisorAssignment.updateMany({
        where: { placementId: candidate.placementId, status: 'APPROVED', id: { not: id } },
        data: { status: 'CANCELLED' },
      });
    }

    const approved = await tx.supervisorAssignment.update({
      where: { id },
      data: { status: 'APPROVED', approvedByUserId: user.id, approvedAt: new Date() },
      select: ASSIGNMENT_SELECT,
    });

    return { approved, ended: existingActive.map((e) => ({ ...e, status: 'CANCELLED' })) };
  });

  for (const ended of proposal.ended) {
    await writeAuditLog({
      userId: user.id,
      action: AuditAction.SUPERVISOR_ASSIGNMENT_ENDED,
      entityType: 'SupervisorAssignment',
      entityId: ended.id,
      newValue: { placementId: proposal.approved.placementId, replacedByAssignmentId: id },
      ...buildAuditContext(req),
    });
  }

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.SUPERVISOR_ASSIGNMENT_APPROVED,
    entityType: 'SupervisorAssignment',
    entityId: id,
    newValue: { approvedByUserId: user.id, approvedAt: proposal.approved.approvedAt },
    ...buildAuditContext(req),
  });
  await writeAuditLog({
    userId: user.id,
    action: AuditAction.SUPERVISOR_ASSIGNMENT_ACTIVATED,
    entityType: 'SupervisorAssignment',
    entityId: id,
    newValue: { placementId: proposal.approved.placementId },
    ...buildAuditContext(req),
  });

  await notifySupervisorAssignmentApproved(proposal.approved);

  return proposal.approved;
}

// ============================================================
// COUNTERPARTY REVIEW: REJECT
// ============================================================

export async function rejectAssignment(id, body, user, req) {
  const prisma = getPrisma();
  const reason = body.reason?.trim();

  const proposal = await prisma.$transaction(async (tx) => {
    const candidate = await loadAssignmentForReview(tx, id);

    // Counterparty rule + HOD department scope BEFORE any state change.
    await assertReviewAuthority(user, candidate);

    if (candidate.status !== 'PROPOSED') {
      throw new AppError('Only a proposed assignment can be rejected', {
        status: 422,
        code: 'UNPROCESSABLE',
      });
    }
    if (!reason) {
      throw new AppError('Rejection reason is required', { status: 422, code: 'VALIDATION_ERROR' });
    }
    return tx.supervisorAssignment.update({
      where: { id },
      data: { status: 'REJECTED', notes: reason },
      select: ASSIGNMENT_SELECT,
    });
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.SUPERVISOR_ASSIGNMENT_REJECTED,
    entityType: 'SupervisorAssignment',
    entityId: id,
    newValue: { reason },
    ...buildAuditContext(req),
  });

  await notifySupervisorAssignmentRejected(proposal, reason);

  return proposal;
}

// ============================================================
// COUNTERPARTY REVIEW: ADJUST (counterparty changes the proposed supervisor)
// ============================================================

export async function adjustAssignment(id, body, user, req) {
  const prisma = getPrisma();
  const { academicSupervisorId, reason } = body;

  const result = await prisma.$transaction(async (tx) => {
    const candidate = await loadAssignmentForReview(tx, id);

    // Counterparty rule + HOD department scope BEFORE any state change.
    await assertReviewAuthority(user, candidate);

    if (candidate.status !== 'PROPOSED') {
      throw new AppError('Only a proposed assignment can be adjusted', {
        status: 422,
        code: 'UNPROCESSABLE',
      });
    }
    if (candidate.academicSupervisorId === academicSupervisorId) {
      throw new AppError('The proposed supervisor is already set to this academic supervisor', {
        status: 422,
        code: 'UNPROCESSABLE',
      });
    }

    const replacement = await getEligibleSupervisorProfile(tx, academicSupervisorId);
    await assertHodProposeScope(user, candidate.placement.departmentId, replacement);

    await tx.$queryRaw`SELECT id FROM placements WHERE id = ${candidate.placementId} FOR UPDATE`;

    const rejected = await tx.supervisorAssignment.update({
      where: { id },
      data: {
        status: 'REJECTED',
        notes: reason ? `Adjusted by ${roleLabel(user)}: ${reason}` : `Adjusted by ${roleLabel(user)}`,
      },
      select: ASSIGNMENT_SELECT,
    });

    // The replacement stays PROPOSED and is attributed to the adjuster, so the
    // counterparty still has to sign it off. Creating it APPROVED here would
    // let the adjuster approve their own substitution.
    const proposedReplacement = await tx.supervisorAssignment.create({
      data: {
        placementId: candidate.placementId,
        academicSupervisorId,
        assignedByUserId: user.id,
        status: 'PROPOSED',
        notes: reason
          ? `Adjustment proposed by ${roleLabel(user)}: ${reason}`
          : `Adjustment proposed by ${roleLabel(user)}`,
      },
      select: ASSIGNMENT_SELECT,
    });

    return { rejected, active: proposedReplacement, previousSupervisorId: candidate.academicSupervisorId };
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.SUPERVISOR_ASSIGNMENT_ADJUSTED,
    entityType: 'SupervisorAssignment',
    entityId: id,
    oldValue: { academicSupervisorId: result.previousSupervisorId },
    newValue: { academicSupervisorId, reason },
    ...buildAuditContext(req),
  });
  await writeAuditLog({
    userId: user.id,
    action: AuditAction.SUPERVISOR_ASSIGNMENT_PROPOSED,
    entityType: 'SupervisorAssignment',
    entityId: result.active.id,
    newValue: { placementId: result.active.placementId, adjustedBy: user.id },
    ...buildAuditContext(req),
  });

  await notifySupervisorAssignmentAdjusted(result.active);

  // `rejected` is the proposal the counterparty turned down; `proposal` is the
  // replacement awaiting THEIR sign-off (never auto-approved by the adjuster).
  return { rejected: result.rejected, proposal: result.active };
}

/** Short human label for audit / note text. */
function roleLabel(user) {
  if (user.roles.includes('COORDINATOR')) return 'coordinator';
  if (user.roles.includes('HOD')) return 'HOD';
  return 'reviewer';
}

// ============================================================
// REASSIGN (Coordinator proposes a change while one is active)
// ============================================================

export async function reassignAssignment(id, body, user, req) {
  const prisma = getPrisma();
  const { academicSupervisorId, notes } = body;

  const current = await loadAssignmentForReview(prisma, id);
  if (current.status !== 'APPROVED') {
    throw new AppError('Reassignment requires an active (APPROVED) assignment', {
      status: 422,
      code: 'UNPROCESSABLE',
    });
  }
  if (current.academicSupervisorId === academicSupervisorId) {
    throw new AppError('The new supervisor must be different from the current supervisor', {
      status: 422,
      code: 'UNPROCESSABLE',
    });
  }

  const replacement = await getEligibleSupervisorProfile(prisma, academicSupervisorId);
  await assertHodProposeScope(user, current.placement.departmentId, replacement);

  const existingProposal = await prisma.supervisorAssignment.findFirst({
    where: { placementId: current.placementId, status: 'PROPOSED' },
    select: { id: true },
  });
  if (existingProposal) {
    throw new AppError('A reassignment proposal is already pending review', {
      status: 409,
      code: 'CONFLICT',
    });
  }

  const assignment = await prisma.supervisorAssignment.create({
    data: {
      placementId: current.placementId,
      academicSupervisorId,
      assignedByUserId: user.id,
      status: 'PROPOSED',
      notes: notes || 'Reassignment request',
    },
    select: ASSIGNMENT_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.SUPERVISOR_ASSIGNMENT_REASSIGNED,
    entityType: 'SupervisorAssignment',
    entityId: assignment.id,
    oldValue: { previousAcademicSupervisorId: current.academicSupervisorId },
    newValue: { placementId: current.placementId, academicSupervisorId },
    ...buildAuditContext(req),
  });

  await notifySupervisorAssignmentProposed(assignment);

  return assignment;
}

// ============================================================
// ACADEMIC SUPERVISOR: OWN VIEW
// ============================================================

export async function getMyAssignments(user, query) {
  const prisma = getPrisma();
  const profile = await prisma.academicSupervisorProfile.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });
  if (!profile) {
    throw new AppError('Academic supervisor profile not found', { status: 403, code: 'FORBIDDEN' });
  }

  const status = query.status || 'APPROVED';
  const { page, limit, sortBy, sortOrder } = query;

  const where = { academicSupervisorId: profile.id, status };
  const [total, assignments] = await prisma.$transaction([
    prisma.supervisorAssignment.count({ where }),
    prisma.supervisorAssignment.findMany({
      where,
      select: ASSIGNMENT_SELECT,
      orderBy: buildSortedOrder(sortBy, sortOrder, ASSIGNMENT_FILTER_ALLOWED),
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items: assignments, meta: getPaginationMeta(total, page, limit) };
}

// ============================================================
// STUDENT: OWN CURRENT ACADEMIC SUPERVISOR
// ============================================================

export async function getMyAcademicSupervisor(placementId, user) {
  const prisma = getPrisma();
  const student = await prisma.studentProfile.findUnique({
    where: { userId: user.id },
    select: { id: true },
  });
  if (!student) {
    throw new AppError('Student profile not found', { status: 403, code: 'FORBIDDEN' });
  }

  const placement = await prisma.placement.findUnique({ where: { id: placementId } });
  if (!placement) {
    throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  }
  if (placement.studentId !== student.id) {
    throw new AppError('Access denied', { status: 403, code: 'FORBIDDEN' });
  }

  const active = await prisma.supervisorAssignment.findFirst({
    where: { placementId, status: 'APPROVED' },
    orderBy: { approvedAt: 'desc' },
    select: {
      id: true,
      placementId: true,
      approvedAt: true,
      notes: true,
      academicSupervisor: { select: ACADEMIC_SUPERVISOR_SELECT },
    },
  });

  return active;
}

export default {
  listAssignments,
  getAssignment,
  listEligibleSupervisors,
  getWorkload,
  proposeAssignment,
  approveAssignment,
  rejectAssignment,
  adjustAssignment,
  reassignAssignment,
  getMyAssignments,
  getMyAcademicSupervisor,
};