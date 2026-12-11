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
 * Company supervisor account/profile service.
 *
 * Company supervisors are PERSISTENT user accounts: one account per real
 * person, never created per student or per placement request. A supervisor
 * may supervise many students across departments/academic years. Only the
 * profile fields supported by the User + CompanySupervisorProfile schema are
 * managed here; deactivation never destroys historical placements/accounts.
 */

const PROFILE_INCLUDE = {
  user: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      isActive: true,
    },
  },
  organization: {
    select: { id: true, name: true, isActive: true },
  },
};

function profileToResponse(profile) {
  return {
    id: profile.id,
    userId: profile.userId,
    firstName: profile.user.firstName,
    lastName: profile.user.lastName,
    email: profile.user.email,
    organizationId: profile.organizationId,
    organizationName: profile.organization.name,
    jobTitle: profile.jobTitle,
    isPrimary: profile.isPrimary,
    isActive: profile.isActive,
    createdAt: profile.createdAt,
    updatedAt: profile.updatedAt,
  };
}

export async function getCompanySupervisorProfile(userId) {
  const prisma = getPrisma();
  const profile = await prisma.companySupervisorProfile.findUnique({
    where: { userId },
    include: PROFILE_INCLUDE,
  });
  if (!profile) {
    throw new AppError('Company supervisor profile not found', {
      status: 404,
      code: 'NOT_FOUND',
    });
  }
  return profile;
}

export function assertCompanySupervisorRole(user) {
  if (!user.roles.includes('COMPANY_SUPERVISOR')) {
    throw new AppError('Access denied', { status: 403, code: 'FORBIDDEN' });
  }
}

export async function isOrganizationManager(user) {
  return user.roles.some((r) => r === 'COORDINATOR' || r === 'HOD');
}

function profileOrderBy(sortBy, sortOrder) {
  const dir = sortOrder === 'asc' ? 'asc' : 'desc';
  if (sortBy === 'firstName' || sortBy === 'lastName') {
    return [{ user: { [sortBy]: dir } }];
  }
  return [{ createdAt: dir }];
}

function studentNameOrderBy(sortBy, sortOrder) {
  const dir = sortOrder === 'asc' ? 'asc' : 'desc';
  if (sortBy === 'firstName' || sortBy === 'lastName') {
    return [{ student: { user: { [sortBy]: dir } } }];
  }
  return [{ student: { createdAt: dir } }];
}

// ============================================================
// LIST / GET
// ============================================================

export async function listCompanySupervisors(query) {
  const prisma = getPrisma();
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;

  const where = {
    ...(query.organizationId ? { organizationId: query.organizationId } : {}),
    ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
    ...(query.search
      ? {
          user: {
            OR: [
              { firstName: { contains: query.search } },
              { lastName: { contains: query.search } },
              { email: { contains: query.search } },
            ],
          },
        }
      : {}),
  };

  const [profiles, total] = await Promise.all([
    prisma.companySupervisorProfile.findMany({
      where,
      include: PROFILE_INCLUDE,
      orderBy: profileOrderBy(query.sortBy, query.sortOrder),
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.companySupervisorProfile.count({ where }),
  ]);

  return { items: profiles.map(profileToResponse), meta: getPaginationMeta(total, page, limit) };
}

export async function getCompanySupervisorById(id, user) {
  const prisma = getPrisma();

  // COORDINATOR/HOD see any profile; a COMPANY_SUPERVISOR only their own.
  const profile = await prisma.companySupervisorProfile.findUnique({
    where: { id },
    include: PROFILE_INCLUDE,
  });
  if (!profile) {
    throw new AppError('Company supervisor not found', { status: 404, code: 'NOT_FOUND' });
  }

  const manager = await isOrganizationManager(user);
  if (!manager && profile.userId !== user.id) {
    throw new AppError('Company supervisor not found', { status: 404, code: 'NOT_FOUND' });
  }

  return profileToResponse(profile);
}

// ============================================================
// CREATE / UPDATE / STATUS
// ============================================================

export async function createCompanySupervisor(payload, actor, req) {
  const prisma = getPrisma();
  const email = payload.email.trim().toLowerCase();

  // Generate activation token instead of requiring temporary password
  const activationToken = generateActivationToken();
  const activationTokenExpiry = getActivationTokenExpiry();

  const organization = await prisma.organization.findFirst({
    where: { id: payload.organizationId, isActive: true },
    select: { id: true },
  });
  if (!organization) {
    throw new AppError('Organization not found or inactive', { status: 404, code: 'NOT_FOUND' });
  }

  const existingUser = await prisma.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existingUser) {
    throw new AppError('Email address is already in use', { status: 409, code: 'CONFLICT' });
  }

  // Generate placeholder password (user will set real password via activation email)
  const passwordHash = await hashPassword(crypto.randomBytes(32).toString('hex'));

  const { profile } = await prisma.$transaction(async (tx) => {
    if (payload.isPrimary) {
      await tx.companySupervisorProfile.updateMany({
        where: { organizationId: payload.organizationId },
        data: { isPrimary: false },
      });
    }

    const role = await tx.role.findUnique({ where: { role: 'COMPANY_SUPERVISOR' } });
    if (!role) {
      throw new AppError('COMPANY_SUPERVISOR role is not seeded', {
        status: 500,
        code: 'INTERNAL_ERROR',
      });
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

    const profile = await tx.companySupervisorProfile.create({
      data: {
        userId: user.id,
        organizationId: payload.organizationId,
        jobTitle: payload.jobTitle,
        isPrimary: payload.isPrimary ?? false,
      },
      include: PROFILE_INCLUDE,
    });

    return { profile };
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.COMPANY_SUPERVISOR_CREATED,
    entityType: 'CompanySupervisorProfile',
    entityId: profile.id,
    newValue: { email: profile.user.email, organizationId: profile.organizationId },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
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

  return { ...profileToResponse(profile), activationEmailSent };
}

export async function updateCompanySupervisor(id, payload, actor, req) {
  const prisma = getPrisma();

  const existing = await prisma.companySupervisorProfile.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Company supervisor not found', { status: 404, code: 'NOT_FOUND' });
  }

  if (payload.organizationId && payload.organizationId !== existing.organizationId) {
    const orgExists = await prisma.organization.count({ where: { id: payload.organizationId } });
    if (orgExists === 0) {
      throw new AppError('Organization not found', { status: 404, code: 'NOT_FOUND' });
    }
  }

  const data = {
    jobTitle: payload.jobTitle,
    isPrimary: payload.isPrimary,
    organizationId: payload.organizationId,
  };
  for (const key of Object.keys(data)) {
    if (data[key] === undefined) delete data[key];
  }

  const profile = await prisma.$transaction(async (tx) => {
    if (payload.isPrimary === true) {
      const orgId = payload.organizationId ?? existing.organizationId;
      await tx.companySupervisorProfile.updateMany({
        where: { organizationId: orgId, id: { not: id } },
        data: { isPrimary: false },
      });
    }

    return tx.companySupervisorProfile.update({
      where: { id },
      data,
      include: PROFILE_INCLUDE,
    });
  });

  await writeAuditLog({
    userId: actor.id,
    action: AuditAction.COMPANY_SUPERVISOR_UPDATED,
    entityType: 'CompanySupervisorProfile',
    entityId: profile.id,
    oldValue: {
      jobTitle: existing.jobTitle,
      isPrimary: existing.isPrimary,
      organizationId: existing.organizationId,
    },
    newValue: {
      jobTitle: payload.jobTitle,
      isPrimary: payload.isPrimary,
      organizationId: payload.organizationId,
    },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return profileToResponse(profile);
}

export async function setCompanySupervisorStatus(id, isActive, actor, req) {
  const prisma = getPrisma();

  const existing = await prisma.companySupervisorProfile.findUnique({ where: { id } });
  if (!existing) {
    throw new AppError('Company supervisor not found', { status: 404, code: 'NOT_FOUND' });
  }

  const profile = await prisma.$transaction(async (tx) => {
    const updated = await tx.companySupervisorProfile.update({
      where: { id },
      data: { isActive },
      include: PROFILE_INCLUDE,
    });

    if (isActive === false) {
      await tx.user.update({
        where: { id: existing.userId },
        data: { isActive: false },
      });
    }

    return updated;
  });

  await writeAuditLog({
    userId: actor.id,
    action: isActive ? AuditAction.COMPANY_SUPERVISOR_UPDATED : AuditAction.COMPANY_SUPERVISOR_DEACTIVATED,
    entityType: 'CompanySupervisorProfile',
    entityId: profile.id,
    oldValue: { isActive: existing.isActive },
    newValue: { isActive },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return profileToResponse(profile);
}

// ============================================================
// OWN (me) ENDPOINTS
// ============================================================

export async function getOwnProfile(user) {
  assertCompanySupervisorRole(user);
  return profileToResponse(await getCompanySupervisorProfile(user.id));
}

export async function listOwnStudents(user, query) {
  assertCompanySupervisorRole(user);
  const prisma = getPrisma();
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;

  const own = await getCompanySupervisorProfile(user.id);

  // Scope by organization — the same authority used by
  // assertCompanySupervisorPlacementScope and every other company-supervisor
  // code path. `Placement.companySupervisorId` is an optional fine-grained
  // assignment and is not populated for organization-hosted placements.
  const where = {
    organizationId: own.organizationId,
    ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
    ...(query.departmentId ? { departmentId: query.departmentId } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.placement.findMany({
      where,
      select: {
        id: true,
        student: {
          select: {
            id: true,
            studentId: true,
            programName: true,
            academicLevel: true,
            department: { select: { id: true, name: true, code: true } },
            user: { select: { id: true, firstName: true, lastName: true, email: true } },
          },
        },
      },
      orderBy: studentNameOrderBy(query.sortBy, query.sortOrder),
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.placement.count({ where }),
  ]);

  return { items, meta: getPaginationMeta(total, page, limit) };
}

export async function listOwnPlacements(user, query) {
  assertCompanySupervisorRole(user);
  const prisma = getPrisma();
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;

  const own = await getCompanySupervisorProfile(user.id);

  // Organization scope (see listOwnStudents).
  const where = {
    organizationId: own.organizationId,
    ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
    ...(query.status ? { status: query.status } : {}),
  };

  // Search: student identity (firstName/lastName/email/studentId) or
  // organization name. Applied on top of the company supervisor scope so
  // results always stay within this supervisor's own placements.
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
      select: {
        id: true,
        studentId: true,
        organizationId: true,
        academicYearId: true,
        departmentId: true,
        companySupervisorId: true,
        startDate: true,
        expectedEndDate: true,
        actualEndDate: true,
        status: true,
        placementSource: true,
        createdAt: true,
        updatedAt: true,
        organization: { select: { id: true, name: true } },
        student: {
          select: {
            id: true,
            userId: true,
            studentId: true,
            programName: true,
            academicLevel: true,
            department: { select: { id: true, name: true, code: true } },
            user: { select: { id: true, firstName: true, lastName: true } },
          },
        },
      },
      orderBy: buildSortedOrder(query.sortBy, query.sortOrder, [
        'startDate',
        'expectedEndDate',
        'createdAt',
        'status',
      ]),
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.placement.count({ where }),
  ]);

  return { items, meta: getPaginationMeta(total, page, limit) };
}

export default {
  listCompanySupervisors,
  getCompanySupervisorById,
  createCompanySupervisor,
  updateCompanySupervisor,
  setCompanySupervisorStatus,
  getOwnProfile,
  listOwnStudents,
  listOwnPlacements,
};