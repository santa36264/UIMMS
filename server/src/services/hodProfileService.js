import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { hashPassword } from '../auth/password.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import crypto from 'crypto';
import { generateActivationToken, getActivationTokenExpiry } from '../utils/tokenUtils.js';
import emailService from './emailService.js';
import logger from '../utils/logger.js';

/**
 * HOD Profile service (Stage 11 FIX).
 *
 * Manages the HodProfile records that link HOD users to departments.
 * Only COORDINATOR users (with hod-profile:manage permission) may create,
 * update, or deactivate HOD profiles. HOD users cannot manage their own profiles.
 *
 * Security invariant:
 *   - A normal user MUST NOT be able to choose their own HOD department.
 *   - HOD department assignment is controlled exclusively by an authorised
 *     Coordinator via this service.
 *   - Deactivation preserves historical records — never deletes.
 */

const PROFILE_SELECT = {
  id: true,
  departmentId: true,       // needed by the client edit form to pre-select current dept
  isActive: true,
  createdAt: true,
  updatedAt: true,
  user: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      isActive: true,
      roleAssignments: { select: { role: { select: { role: true } } } },
    },
  },
  department: { select: { id: true, name: true, code: true } },
};

function buildAuditContext(req) {
  return { ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'] };
}

function profileOrderBy(sortBy, sortOrder) {
  const dir = sortOrder === 'asc' ? 'asc' : 'desc';
  if (sortBy === 'firstName' || sortBy === 'lastName') {
    return [{ user: { [sortBy]: dir } }];
  }
  return [{ createdAt: dir }];
}

// ============================================================
// LIST
// ============================================================

export async function listHodProfiles(query) {
  const prisma = getPrisma();
  const { departmentId, isActive, search, page, limit, sortBy, sortOrder } = query;

  const where = {};
  if (departmentId) where.departmentId = departmentId;
  if (isActive !== undefined) where.isActive = isActive;
  if (search) {
    where.user = {
      OR: [
        { firstName: { contains: search } },
        { lastName: { contains: search } },
        { email: { contains: search } },
      ],
    };
  }

  const [total, profiles] = await prisma.$transaction([
    prisma.hodProfile.count({ where }),
    prisma.hodProfile.findMany({
      where,
      select: PROFILE_SELECT,
      orderBy: profileOrderBy(sortBy, sortOrder),
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items: profiles, meta: getPaginationMeta(total, page, limit) };
}

// ============================================================
// GET BY ID
// ============================================================

export async function getHodProfileById(id) {
  const prisma = getPrisma();
  const profile = await prisma.hodProfile.findUnique({
    where: { id },
    select: PROFILE_SELECT,
  });
  if (!profile) {
    throw new AppError('HOD profile not found', { status: 404, code: 'NOT_FOUND' });
  }
  return profile;
}

// ============================================================
// CREATE (Coordinator-only: creates User + HOD role + HodProfile)
// ============================================================

export async function createHodProfile(payload, actor, req) {
  const prisma = getPrisma();
  const email = payload.email.trim().toLowerCase();

  // Generate activation token instead of requiring temporary password
  const activationToken = generateActivationToken();
  const activationTokenExpiry = getActivationTokenExpiry();

  // Verify department exists.
  const department = await prisma.department.findUnique({
    where: { id: payload.departmentId },
    select: { id: true, isActive: true },
  });
  if (!department || !department.isActive) {
    throw new AppError('Department not found or inactive', { status: 404, code: 'NOT_FOUND' });
  }

  // Check email uniqueness.
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AppError('Email address is already in use', { status: 409, code: 'CONFLICT' });
  }

  // Enforce one active HOD per department.
  const activeHodForDept = await prisma.hodProfile.findFirst({
    where: { departmentId: payload.departmentId, isActive: true },
    select: { id: true, user: { select: { firstName: true, lastName: true, email: true } } },
  });
  if (activeHodForDept) {
    throw new AppError(
      `Department already has an active HOD (${activeHodForDept.user.firstName} ${activeHodForDept.user.lastName} — ${activeHodForDept.user.email}). ` +
      `Deactivate the current HOD before assigning a new one, or use Edit to reassign the existing profile.`,
      { status: 409, code: 'CONFLICT' }
    );
  }

  // Generate placeholder password
  const passwordHash = await hashPassword(crypto.randomBytes(32).toString('hex'));

  const profile = await prisma.$transaction(async (tx) => {
    const role = await tx.role.findUnique({ where: { role: 'HOD' } });
    if (!role) {
      throw new AppError('HOD role is not seeded', { status: 500, code: 'INTERNAL_ERROR' });
    }

    const user = await tx.user.create({
      data: {
        firstName: payload.firstName,
        lastName: payload.lastName,
        email,
        passwordHash,
        // Activation fields
        isActivated: false,
        activationToken,
        activationTokenExpiry,
        passwordChangedAt: null,
        roleAssignments: { create: { roleId: role.id } },
      },
    });

    return tx.hodProfile.create({
      data: {
        userId: user.id,
        departmentId: payload.departmentId,
        isActive: true,
      },
      select: PROFILE_SELECT,
    });
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.HOD_PROFILE_CREATED,
    entityType: 'HodProfile',
    entityId: profile.id,
    newValue: { email: profile.user.email, departmentId: payload.departmentId },
    ...buildAuditContext(req),
  });

  // Send activation email
  let activationEmailSent = false;
  try {
    const fullName = `${payload.firstName} ${payload.lastName}`;
    await emailService.sendActivationEmail(email, fullName, activationToken);
    activationEmailSent = true;
  } catch (emailError) {
    logger.error(`Failed to send activation email to ${email}:`, emailError);
  }

  return { ...profile, activationEmailSent };
}

// ============================================================
// UPDATE (change department assignment)
// ============================================================

export async function updateHodProfile(id, payload, actor, req) {
  const prisma = getPrisma();

  const existing = await prisma.hodProfile.findUnique({
    where: { id },
    include: { user: { select: { id: true, email: true } } },
  });
  if (!existing) {
    throw new AppError('HOD profile not found', { status: 404, code: 'NOT_FOUND' });
  }

  // ── Department reassignment ───────────────────────────────────────────────
  if (payload.departmentId && payload.departmentId !== existing.departmentId) {
    const dept = await prisma.department.findUnique({ where: { id: payload.departmentId } });
    if (!dept) {
      throw new AppError('Department not found', { status: 404, code: 'NOT_FOUND' });
    }
    // Enforce one active HOD per department on reassignment.
    const activeHodForDept = await prisma.hodProfile.findFirst({
      where: { departmentId: payload.departmentId, isActive: true, id: { not: id } },
      select: { id: true, user: { select: { firstName: true, lastName: true, email: true } } },
    });
    if (activeHodForDept) {
      throw new AppError(
        `Department already has an active HOD (${activeHodForDept.user.firstName} ${activeHodForDept.user.lastName} — ${activeHodForDept.user.email}). ` +
        `Deactivate that HOD first before reassigning this profile.`,
        { status: 409, code: 'CONFLICT' }
      );
    }
  }

  // ── Email uniqueness check ────────────────────────────────────────────────
  if (payload.email && payload.email !== existing.user.email) {
    const emailTaken = await prisma.user.findUnique({
      where: { email: payload.email },
      select: { id: true },
    });
    if (emailTaken) {
      throw new AppError('Email address is already in use by another account', {
        status: 409,
        code: 'CONFLICT',
      });
    }
  }

  const oldDepartmentId = existing.departmentId;

  // ── Update User fields (name / email) ─────────────────────────────────────
  const userUpdate = {};
  if (payload.firstName) userUpdate.firstName = payload.firstName;
  if (payload.lastName)  userUpdate.lastName  = payload.lastName;
  if (payload.email)     userUpdate.email     = payload.email;

  if (Object.keys(userUpdate).length > 0) {
    await prisma.user.update({
      where: { id: existing.user.id },
      data: userUpdate,
    });
  }

  // ── Update HodProfile (department) ───────────────────────────────────────
  const profile = await prisma.hodProfile.update({
    where: { id },
    data: { departmentId: payload.departmentId ?? existing.departmentId },
    select: PROFILE_SELECT,
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.HOD_PROFILE_UPDATED,
    entityType: 'HodProfile',
    entityId: id,
    oldValue: {
      departmentId: oldDepartmentId,
      email: existing.user.email,
    },
    newValue: {
      departmentId: profile.department.id,
      ...(userUpdate.email ? { email: userUpdate.email } : {}),
      ...(userUpdate.firstName ? { firstName: userUpdate.firstName } : {}),
      ...(userUpdate.lastName  ? { lastName:  userUpdate.lastName  } : {}),
    },
    ...buildAuditContext(req),
  });

  return profile;
}

// ============================================================
// DEACTIVATE / REACTIVATE
// ============================================================

export async function setHodProfileStatus(id, isActive, actor, req) {
  const prisma = getPrisma();

  const existing = await prisma.hodProfile.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('HOD profile not found', { status: 404, code: 'NOT_FOUND' });
  }

  const profile = await prisma.hodProfile.update({
    where: { id },
    data: { isActive },
    select: PROFILE_SELECT,
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.HOD_PROFILE_DEACTIVATED,
    entityType: 'HodProfile',
    entityId: id,
    oldValue: { isActive: existing.isActive },
    newValue: { isActive },
    ...buildAuditContext(req),
  });

  return profile;
}

export default { listHodProfiles, getHodProfileById, createHodProfile, updateHodProfile, setHodProfileStatus };
