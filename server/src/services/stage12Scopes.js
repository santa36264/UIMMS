import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';

/**
 * Stage 12 — shared scope/authorization helpers.
 *
 * All scope checks derive identity and authority from the authenticated user
 * (req.user) and server-side database records. Client-supplied IDs for
 * studentId, supervisorId, organizationId, or departmentId are NEVER trusted
 * for authorization.
 */

// ============================================================
// STUDENT SCOPE
// ============================================================

/**
 * Returns the StudentProfile for the authenticated user, or throws 403.
 */
export async function getStudentProfileForUser(userId) {
  const prisma = getPrisma();
  const profile = await prisma.studentProfile.findUnique({
    where: { userId },
    select: { id: true, userId: true, departmentId: true },
  });
  if (!profile) {
    throw new AppError('Student profile not found', { status: 403, code: 'FORBIDDEN' });
  }
  return profile;
}

/**
 * Asserts that the given placement belongs to the authenticated student.
 * Also optionally asserts the placement is ACTIVE (for write operations).
 *
 * @param {string} placementId
 * @param {string} studentProfileId  - from getStudentProfileForUser
 * @param {boolean} requireActive    - if true, placement must be ACTIVE
 * @returns the full placement record
 */
export async function assertStudentOwnPlacement(placementId, studentProfileId, requireActive = false) {
  const prisma = getPrisma();
  const placement = await prisma.placement.findUnique({
    where: { id: placementId },
    select: {
      id: true,
      studentId: true,
      organizationId: true,
      departmentId: true,
      companySupervisorId: true,
      status: true,
      startDate: true,
      expectedEndDate: true,
    },
  });
  if (!placement || placement.studentId !== studentProfileId) {
    throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  }
  if (requireActive && placement.status !== 'ACTIVE') {
    throw new AppError(
      `This operation requires an active placement (current status: ${placement.status})`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }
  return placement;
}

// ============================================================
// COMPANY SUPERVISOR SCOPE
// ============================================================

/**
 * Returns the CompanySupervisorProfile for the authenticated user, or throws 403.
 */
export async function getCompanySupervisorProfileForUser(userId) {
  const prisma = getPrisma();
  const profile = await prisma.companySupervisorProfile.findUnique({
    where: { userId },
    select: { id: true, userId: true, organizationId: true, isActive: true },
  });
  if (!profile || !profile.isActive) {
    throw new AppError('Company supervisor profile not found or inactive', {
      status: 403,
      code: 'FORBIDDEN',
    });
  }
  return profile;
}

/**
 * Asserts the given placement belongs to the company supervisor's organization.
 * Optionally asserts the placement is ACTIVE.
 *
 * @param {string} placementId
 * @param {string} organizationId   - from getCompanySupervisorProfileForUser
 * @param {boolean} requireActive
 * @returns the placement
 */
export async function assertCompanySupervisorPlacementScope(
  placementId,
  organizationId,
  requireActive = false
) {
  const prisma = getPrisma();
  const placement = await prisma.placement.findUnique({
    where: { id: placementId },
    select: {
      id: true,
      studentId: true,
      organizationId: true,
      departmentId: true,
      companySupervisorId: true,
      status: true,
      startDate: true,
      expectedEndDate: true,
    },
  });
  if (!placement || placement.organizationId !== organizationId) {
    throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  }
  if (requireActive && placement.status !== 'ACTIVE') {
    throw new AppError(
      `This operation requires an active placement (current status: ${placement.status})`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }
  return placement;
}

// ============================================================
// ACADEMIC SUPERVISOR SCOPE
// ============================================================

/**
 * Returns the AcademicSupervisorProfile for the authenticated user, or throws 403.
 */
export async function getAcademicSupervisorProfileForUser(userId) {
  const prisma = getPrisma();
  const profile = await prisma.academicSupervisorProfile.findUnique({
    where: { userId },
    select: { id: true, userId: true, departmentId: true, isActive: true },
  });
  if (!profile || !profile.isActive) {
    throw new AppError('Academic supervisor profile not found or inactive', {
      status: 403,
      code: 'FORBIDDEN',
    });
  }
  return profile;
}

/**
 * Asserts that the academic supervisor has an APPROVED SupervisorAssignment
 * for the given placement. This is the authoritative academic-supervisor scope check.
 *
 * @param {string} placementId
 * @param {string} academicSupervisorProfileId  - from getAcademicSupervisorProfileForUser
 * @param {boolean} requireActive               - if true, placement must be ACTIVE
 * @returns the placement
 */
export async function assertAcademicSupervisorPlacementScope(
  placementId,
  academicSupervisorProfileId,
  requireActive = false
) {
  const prisma = getPrisma();

  const assignment = await prisma.supervisorAssignment.findFirst({
    where: {
      placementId,
      academicSupervisorId: academicSupervisorProfileId,
      status: 'APPROVED',
    },
    select: { id: true },
  });
  if (!assignment) {
    throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  }

  const placement = await prisma.placement.findUnique({
    where: { id: placementId },
    select: {
      id: true,
      studentId: true,
      organizationId: true,
      departmentId: true,
      companySupervisorId: true,
      status: true,
      startDate: true,
      expectedEndDate: true,
    },
  });
  if (!placement) {
    throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  }
  if (requireActive && placement.status !== 'ACTIVE') {
    throw new AppError(
      `This operation requires an active placement (current status: ${placement.status})`,
      { status: 422, code: 'UNPROCESSABLE' }
    );
  }
  return placement;
}

// ============================================================
// HOD SCOPE (mirrors Stage 11 pattern exactly)
// ============================================================

/**
 * Returns the HOD's active HodProfile, or throws 403.
 * Used for list-query filtering — the returned departmentId is applied
 * server-side and cannot be overridden by client query params.
 */
export async function getHodProfileForUser(user) {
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

/**
 * Asserts the HOD's department matches the target resource's department.
 */
export async function assertHodDepartmentScope(user, departmentId) {
  const hodProfile = await getHodProfileForUser(user);
  if (hodProfile.departmentId !== departmentId) {
    throw new AppError('Access denied: resource belongs to a different department', {
      status: 403,
      code: 'FORBIDDEN',
    });
  }
}

// ============================================================
// COORDINATOR / MANAGER CHECK
// ============================================================

export function isManager(user) {
  return user.roles.some((r) => r === 'COORDINATOR' || r === 'HOD');
}

// ============================================================
// PLACEMENT LOOKUP (generic, scope applied by caller)
// ============================================================

/**
 * Loads a placement by id. Returns null if not found.
 * The caller is responsible for applying ownership/scope checks.
 */
export async function loadPlacement(placementId) {
  const prisma = getPrisma();
  return prisma.placement.findUnique({
    where: { id: placementId },
    select: {
      id: true,
      studentId: true,
      organizationId: true,
      departmentId: true,
      companySupervisorId: true,
      status: true,
      startDate: true,
      expectedEndDate: true,
    },
  });
}

// ============================================================
// GENERIC PLACEMENT ACCESS (documents, final reports, magic link)
// ============================================================

/**
 * Resolves placement access for any authenticated user against a placement.
 * Throws 404 when the placement is absent OR the user has no scope on it
 * (IDOR-prevention / ADR-SEC-06: existence is never revealed).
 *
 * @param {object} user - req.user (id, roles)
 * @param {string} placementId
 * @returns {object} the placement record
 */
export async function resolvePlacementAccess(user, placementId) {
  const prisma = getPrisma();
  const placement = await loadPlacement(placementId);
  if (!placement) {
    throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  }
  const roles = user.roles || [];
  if (roles.includes('COORDINATOR')) return placement;
  if (roles.includes('HOD')) {
    await assertHodDepartmentScope(user, placement.departmentId);
    return placement;
  }
  if (roles.includes('STUDENT')) {
    const sp = await getStudentProfileForUser(user.id);
    if (placement.studentId !== sp.id) {
      throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
    }
    return placement;
  }
  if (roles.includes('COMPANY_SUPERVISOR')) {
    const cp = await getCompanySupervisorProfileForUser(user.id);
    if (placement.organizationId !== cp.organizationId) {
      throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
    }
    return placement;
  }
  if (roles.includes('ACADEMIC_SUPERVISOR')) {
    const ap = await getAcademicSupervisorProfileForUser(user.id);
    await assertAcademicSupervisorPlacementScope(placementId, ap.id);
    return placement;
  }
  throw new AppError('Forbidden', { status: 403, code: 'FORBIDDEN' });
}

export default {
  getStudentProfileForUser,
  assertStudentOwnPlacement,
  getCompanySupervisorProfileForUser,
  assertCompanySupervisorPlacementScope,
  getAcademicSupervisorProfileForUser,
  assertAcademicSupervisorPlacementScope,
  getHodProfileForUser,
  assertHodDepartmentScope,
  isManager,
  loadPlacement,
  resolvePlacementAccess,
};
