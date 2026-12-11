import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { hashPassword } from '../auth/password.js';
import { writeAuditLog } from './auditService.js';
import crypto from 'crypto';
import { generateActivationToken, getActivationTokenExpiry } from '../utils/tokenUtils.js';
import emailService from './emailService.js';
import logger from '../utils/logger.js';

/**
 * Academic Supervisor management service (Option A).
 *
 * HOD can CREATE and MANAGE academic supervisors scoped to their own department.
 * COORDINATOR can manage all departments.
 *
 * Security invariants:
 *   - HOD department is ALWAYS derived from their HodProfile — never from client.
 *   - A HOD cannot create an AS for another department.
 *   - Password must pass strength validation.
 *   - Email must be unique across all users.
 *   - Deactivation preserves history — never hard-deletes.
 */

const PROFILE_SELECT = {
  id: true,
  departmentId: true,
  specialization: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  user: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      phone: true,
      isActive: true,
    },
  },
  department: { select: { id: true, name: true, code: true } },
};

function buildAuditContext(req) {
  return { ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'] };
}

// ─── Resolve acting department ─────────────────────────────────────────────
// For HOD: always use their own department (cannot be widened by client).
// For COORDINATOR: accept optional departmentId from query/body, or return all.
async function resolveActorDepartment(actor, prisma) {
  if (actor.roles.includes('HOD') && !actor.roles.includes('COORDINATOR')) {
    const hod = await prisma.hodProfile.findFirst({
      where: { userId: actor.id, isActive: true },
      select: { departmentId: true },
    });
    if (!hod) throw new AppError('Active HOD profile not found', { status: 403, code: 'FORBIDDEN' });
    return hod.departmentId;
  }
  return null; // coordinator — no forced scope
}

// ─── List ──────────────────────────────────────────────────────────────────

export async function listAcademicSupervisors(actor, query = {}) {
  const prisma = getPrisma();
  const page  = Number(query.page)  || 1;
  const limit = Number(query.limit) || 20;

  // Enforce department scope for HOD
  const forcedDeptId = await resolveActorDepartment(actor, prisma);
  const effectiveDeptId = forcedDeptId ?? query.departmentId;

  const where = {};
  if (effectiveDeptId)            where.departmentId = effectiveDeptId;
  if (query.isActive !== undefined) where.isActive = query.isActive;
  if (query.search) {
    where.user = {
      OR: [
        { firstName: { contains: query.search } },
        { lastName:  { contains: query.search } },
        { email:     { contains: query.search } },
      ],
    };
  }

  const [rows, total] = await Promise.all([
    prisma.academicSupervisorProfile.findMany({
      where,
      select: PROFILE_SELECT,
      orderBy: [{ user: { firstName: 'asc' } }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.academicSupervisorProfile.count({ where }),
  ]);

  return { rows, meta: getPaginationMeta(total, page, limit) };
}

// ─── Get one ───────────────────────────────────────────────────────────────

export async function getAcademicSupervisor(actor, id) {
  const prisma = getPrisma();
  const profile = await prisma.academicSupervisorProfile.findUnique({
    where: { id },
    select: PROFILE_SELECT,
  });
  if (!profile) throw new AppError('Academic supervisor not found', { status: 404, code: 'NOT_FOUND' });

  // HOD can only view their own department
  const forcedDeptId = await resolveActorDepartment(actor, prisma);
  if (forcedDeptId && profile.departmentId !== forcedDeptId) {
    throw new AppError('Academic supervisor not found', { status: 404, code: 'NOT_FOUND' });
  }

  return profile;
}

// ─── Create ────────────────────────────────────────────────────────────────

export async function createAcademicSupervisor(actor, data, req) {
  const prisma = getPrisma();
  const email = data.email.trim().toLowerCase();

  // Resolve department (HOD always gets their own; Coordinator can pass one)
  const forcedDeptId = await resolveActorDepartment(actor, prisma);
  const departmentId = forcedDeptId ?? data.departmentId;

  if (!departmentId) {
    throw new AppError('departmentId is required', { status: 422, code: 'VALIDATION_ERROR' });
  }

  // Verify department exists and is active
  const dept = await prisma.department.findUnique({ where: { id: departmentId } });
  if (!dept || !dept.isActive) {
    throw new AppError('Department not found or inactive', { status: 404, code: 'NOT_FOUND' });
  }

  // Generate activation token instead of validating password
  const activationToken = generateActivationToken();
  const activationTokenExpiry = getActivationTokenExpiry();

  // Check email uniqueness
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AppError('Email address is already in use', { status: 409, code: 'CONFLICT' });
  }

  // Get ACADEMIC_SUPERVISOR role record
  const roleRecord = await prisma.role.findUnique({ where: { role: 'ACADEMIC_SUPERVISOR' } });
  if (!roleRecord) throw new AppError('ACADEMIC_SUPERVISOR role not seeded', { status: 500, code: 'INTERNAL_ERROR' });

  // Generate placeholder password
  const passwordHash = await hashPassword(crypto.randomBytes(32).toString('hex'));

  // Create user + profile + role assignment in one transaction
  const profile = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        firstName:         data.firstName.trim(),
        lastName:          data.lastName.trim(),
        email,
        phone:             data.phone?.trim() ?? null,
        passwordHash,
        // Activation fields
        isActivated: false,
        activationToken,
        activationTokenExpiry,
        passwordChangedAt: null,
        isActive:          true,
        roleAssignments: {
          create: { roleId: roleRecord.id },
        },
      },
    });

    const p = await tx.academicSupervisorProfile.create({
      data: {
        userId:         user.id,
        departmentId,
        specialization: data.specialization?.trim() ?? null,
        isActive:       true,
      },
      select: PROFILE_SELECT,
    });

    return p;
  });

  await writeAuditLog({
    userId:     actor.id,
    action:     'ACADEMIC_SUPERVISOR_CREATED',
    entityType: 'AcademicSupervisorProfile',
    entityId:   profile.id,
    newValue:   JSON.stringify({
      name:       `${data.firstName} ${data.lastName}`,
      email:      data.email,
      department: profile.department?.name,
    }),
    ...buildAuditContext(req),
  });

  // Send activation email
  let activationEmailSent = false;
  try {
    const fullName = `${data.firstName} ${data.lastName}`;
    await emailService.sendActivationEmail(email, fullName, activationToken);
    activationEmailSent = true;
  } catch (emailError) {
    logger.error(`Failed to send activation email to ${email}:`, emailError);
  }

  return { ...profile, activationEmailSent };
}

// ─── Update ────────────────────────────────────────────────────────────────

export async function updateAcademicSupervisor(actor, id, data, req) {
  const prisma = getPrisma();

  const existing = await prisma.academicSupervisorProfile.findUnique({
    where: { id },
    include: { user: { select: { id: true, email: true } } },
  });
  if (!existing) throw new AppError('Academic supervisor not found', { status: 404, code: 'NOT_FOUND' });

  // HOD scope check
  const forcedDeptId = await resolveActorDepartment(actor, prisma);
  if (forcedDeptId && existing.departmentId !== forcedDeptId) {
    throw new AppError('Academic supervisor not found', { status: 404, code: 'NOT_FOUND' });
  }

  // Email uniqueness
  if (data.email && data.email.toLowerCase() !== existing.user.email) {
    const taken = await prisma.user.findUnique({ where: { email: data.email.toLowerCase() }, select: { id: true } });
    if (taken) throw new AppError('Email address is already in use', { status: 409, code: 'CONFLICT' });
  }

  // Update user fields
  const userUpdate = {};
  if (data.firstName) userUpdate.firstName = data.firstName.trim();
  if (data.lastName)  userUpdate.lastName  = data.lastName.trim();
  if (data.email)     userUpdate.email     = data.email.trim().toLowerCase();
  if (data.phone !== undefined) userUpdate.phone = data.phone?.trim() ?? null;

  if (Object.keys(userUpdate).length > 0) {
    await prisma.user.update({ where: { id: existing.user.id }, data: userUpdate });
  }

  // Update profile fields
  const profileUpdate = {};
  if (data.specialization !== undefined) profileUpdate.specialization = data.specialization?.trim() ?? null;

  const profile = await prisma.academicSupervisorProfile.update({
    where: { id },
    data: profileUpdate,
    select: PROFILE_SELECT,
  });

  await writeAuditLog({
    userId:     actor.id,
    action:     'ACADEMIC_SUPERVISOR_UPDATED',
    entityType: 'AcademicSupervisorProfile',
    entityId:   id,
    newValue:   JSON.stringify(userUpdate),
    ...buildAuditContext(req),
  });

  return profile;
}

// ─── Set status ────────────────────────────────────────────────────────────

export async function setAcademicSupervisorStatus(actor, id, isActive, req) {
  const prisma = getPrisma();

  const existing = await prisma.academicSupervisorProfile.findUnique({
    where: { id },
    select: { departmentId: true, user: { select: { id: true } } },
  });
  if (!existing) throw new AppError('Academic supervisor not found', { status: 404, code: 'NOT_FOUND' });

  // HOD scope check
  const forcedDeptId = await resolveActorDepartment(actor, prisma);
  if (forcedDeptId && existing.departmentId !== forcedDeptId) {
    throw new AppError('Academic supervisor not found', { status: 404, code: 'NOT_FOUND' });
  }

  const profile = await prisma.academicSupervisorProfile.update({
    where: { id },
    data: { isActive },
    select: PROFILE_SELECT,
  });

  await writeAuditLog({
    userId:     actor.id,
    action:     isActive ? 'ACADEMIC_SUPERVISOR_ACTIVATED' : 'ACADEMIC_SUPERVISOR_DEACTIVATED',
    entityType: 'AcademicSupervisorProfile',
    entityId:   id,
    newValue:   JSON.stringify({ isActive }),
    ...buildAuditContext(req),
  });

  return profile;
}
