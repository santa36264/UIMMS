import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { writeAuditLog, AuditAction } from './auditService.js';

/**
 * User profile service (Master Fixation).
 *
 * `/users/me` exposes only audience-safe profile fields and accepts only
 * audience-visible display edits. Authorization fields (role, role assignments,
 * user id, department scope, approval authority, account status, password hash,
 * security/session fields, timestamps, arbitrary foreign keys) are NEVER
 * accepted or returned.
 *
 * Security invariant: the authenticated user from req.user is the ONLY identity
 * used. A client-supplied userId is never read, so cross-user updates are
 * impossible by construction.
 */

function auditCtx(req) {
  return { ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'] };
}

async function loadProfileContext(prisma, user) {
  const [student, company, academic, hod] = await Promise.all([
    prisma.studentProfile.findUnique({
      where: { userId: user.id },
      select: { studentId: true, programName: true, academicLevel: true, department: { select: { id: true, name: true, code: true } } },
    }),
    prisma.companySupervisorProfile.findUnique({
      where: { userId: user.id },
      select: { jobTitle: true, isPrimary: true, organization: { select: { id: true, name: true } } },
    }),
    prisma.academicSupervisorProfile.findUnique({
      where: { userId: user.id },
      select: { specialization: true, department: { select: { id: true, name: true, code: true } } },
    }),
    prisma.hodProfile.findUnique({
      where: { userId: user.id },
      select: { department: { select: { id: true, name: true, code: true } } },
    }),
  ]);
  return { student, company, academic, hod };
}

export async function getMyProfile(user) {
  const prisma = getPrisma();
  const userRecord = await prisma.user.findUnique({
    where: { id: user.id },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      roleAssignments: { include: { role: true } },
    },
  });
  if (!userRecord) {
    throw new AppError('User not found', { status: 404, code: 'NOT_FOUND' });
  }

  const context = await loadProfileContext(prisma, userRecord);

  const profile = {};
  if (context.student) profile.student = context.student;
  if (context.company) profile.company = context.company;
  if (context.academic) profile.academic = context.academic;
  if (context.hod) profile.hod = context.hod;

  return {
    id: userRecord.id,
    firstName: userRecord.firstName,
    lastName: userRecord.lastName,
    email: userRecord.email,
    phone: userRecord.phone,
    isActive: userRecord.isActive,
    createdAt: userRecord.createdAt,
    roles: userRecord.roleAssignments.map((ra) => ra.role.role),
    profile,
  };
}

export async function updateMyProfile(user, payload, req) {
  const prisma = getPrisma();

  const existing = await prisma.user.findUnique({ where: { id: user.id } });
  if (!existing) {
    throw new AppError('User not found', { status: 404, code: 'NOT_FOUND' });
  }

  const data = {};
  if (payload.firstName !== undefined) data.firstName = payload.firstName;
  if (payload.lastName !== undefined) data.lastName = payload.lastName;
  if (payload.phone !== undefined) data.phone = payload.phone;

  const updated = await prisma.user.update({
    where: { id: user.id },
    data,
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      isActive: true,
      updatedAt: true,
      roleAssignments: { include: { role: true } },
    },
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.USER_PROFILE_UPDATED,
    entityType: 'User',
    entityId: user.id,
    oldValue: { firstName: existing.firstName, lastName: existing.lastName, phone: existing.phone },
    newValue: {
      firstName: updated.firstName,
      lastName: updated.lastName,
      phone: updated.phone,
    },
    ...auditCtx(req),
  });

  return {
    id: updated.id,
    firstName: updated.firstName,
    lastName: updated.lastName,
    email: updated.email,
    phone: updated.phone,
    isActive: updated.isActive,
    updatedAt: updated.updatedAt,
    roles: updated.roleAssignments.map((ra) => ra.role.role),
  };
}

/**
 * Toggle a supplemental role on a user account (Phase 2 — multi-role).
 *
 * Coordinator-only (USERS_CHANGE_ROLE). Currently supports adding/removing the
 * ACADEMIC_SUPERVISOR role on top of an existing HOD account. When adding AS to
 * a HOD, the AcademicSupervisorProfile department is derived server-side from
 * the user's HodProfile — the client can NOT choose a department.
 *
 * Safety rules:
 *   - Role value comes from a validator enum (`ACADEMIC_SUPERVISOR` only).
 *   - Removing a role may never leave the account with zero roles.
 *   - The ACADEMIC_SUPERVISOR profile record is preserved on removal.
 */
export async function updateUserRole(userId, { role, action }, actor, req) {
  const prisma = getPrisma();

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      roleAssignments: { include: { role: true } },
      hodProfile: { select: { id: true, departmentId: true, isActive: true } },
      academicSupervisorProfile: { select: { id: true } },
    },
  });
  if (!user) {
    throw new AppError('User not found', { status: 404, code: 'NOT_FOUND' });
  }

  const roleRecord = await prisma.role.findUnique({ where: { role } });
  if (!roleRecord) {
    throw new AppError('Target role is not seeded', { status: 500, code: 'INTERNAL_ERROR' });
  }

  const hasRole = user.roleAssignments.some((ra) => ra.role.role === role);

  if (action === 'add') {
    if (hasRole) {
      throw new AppError(`User already holds the ${role} role`, { status: 409, code: 'CONFLICT' });
    }
    // Academic Supervisor profile must exist first; for a HOD account the
    // department is taken from the HodProfile (never from the client).
    if (role === 'ACADEMIC_SUPERVISOR') {
      if (!user.hodProfile) {
        throw new AppError(
          'Only accounts with a HOD profile may be granted the Academic Supervisor role',
          { status: 422, code: 'VALIDATION_ERROR' }
        );
      }
      if (!user.academicSupervisorProfile) {
        await prisma.academicSupervisorProfile.create({
          data: {
            userId: user.id,
            departmentId: user.hodProfile.departmentId,
            isActive: user.hodProfile.isActive,
          },
        });
      }
    }
  } else {
    // action === 'remove'
    if (!hasRole) {
      throw new AppError(`User does not hold the ${role} role`, { status: 409, code: 'CONFLICT' });
    }
    const remaining = user.roleAssignments.filter((ra) => ra.role.role !== role);
    if (remaining.length === 0) {
      throw new AppError('Removing this role would leave the account with no roles', {
        status: 422,
        code: 'VALIDATION_ERROR',
      });
    }
  }

  if (action === 'add') {
    await prisma.userRoleAssignment.create({ data: { userId: user.id, roleId: roleRecord.id } });
  } else {
    await prisma.userRoleAssignment.deleteMany({
      where: { userId: user.id, roleId: roleRecord.id },
    });
  }

  const updated = await prisma.user.findUnique({
    where: { id: user.id },
    select: { roleAssignments: { include: { role: true } } },
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.ROLE_CHANGE,
    entityType: 'User',
    entityId: user.id,
    oldValue: {
      role,
      action: action === 'add' ? 'added' : 'removed',
      from: user.roleAssignments.map((ra) => ra.role.role),
    },
    newValue: {
      to: updated.roleAssignments.map((ra) => ra.role.role),
    },
    ...auditCtx(req),
  });

  return { roles: updated.roleAssignments.map((ra) => ra.role.role) };
}

export default { getMyProfile, updateMyProfile, updateUserRole };