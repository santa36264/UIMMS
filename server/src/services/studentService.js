import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { hashPassword, validatePasswordStrength } from '../auth/password.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import crypto from 'crypto';
import { generateActivationToken, getActivationTokenExpiry } from '../utils/tokenUtils.js';
import emailService from './emailService.js';
import logger from '../utils/logger.js';

/**
 * Student management service.
 *
 * Supports single-student registration by HOD (own department only) and
 * by Coordinator (any department, must supply departmentId explicitly).
 *
 * Security invariants:
 *   - HOD: departmentId is ALWAYS derived from HodProfile — never from the
 *     client. A HOD cannot register a student in another department.
 *   - Coordinator: must supply a valid departmentId explicitly.
 *   - studentId must be unique across the university.
 *   - email must be unique across all users.
 *   - Password is Argon2id hashed; passwordChangedAt = null so
 *     mustChangePassword = true on first login.
 *   - The STUDENT role is assigned automatically — never from client input.
 */

const STUDENT_SELECT = {
  id: true,
  studentId: true,
  programName: true,
  academicLevel: true,
  gender: true,
  phone: true,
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
      createdAt: true,
    },
  },
  department: { select: { id: true, name: true, code: true } },
};

// ── Internal helpers ─────────────────────────────────────────────────────────

async function resolveHodDepartmentId(userId) {
  const prisma = getPrisma();
  const hod = await prisma.hodProfile.findUnique({
    where: { userId },
    select: { departmentId: true, isActive: true },
  });
  if (!hod || !hod.isActive) {
    throw new AppError('HOD profile not found or inactive', {
      status: 403,
      code: 'FORBIDDEN',
    });
  }
  return hod.departmentId;
}

async function assertDepartmentExists(departmentId) {
  const prisma = getPrisma();
  const dept = await prisma.department.findUnique({
    where: { id: departmentId },
    select: { id: true, name: true, isActive: true },
  });
  if (!dept || !dept.isActive) {
    throw new AppError('Department not found or inactive', {
      status: 404,
      code: 'NOT_FOUND',
    });
  }
  return dept;
}

// ── CREATE (single student) ───────────────────────────────────────────────────

export async function createStudent(payload, actor, req) {
  const prisma = getPrisma();
  const email = payload.email.trim().toLowerCase();
  const roles = actor.roles || [];
  const isCoordinator = roles.includes('COORDINATOR');
  const isHod         = roles.includes('HOD');

  // ── Resolve departmentId ─────────────────────────────────────────────────
  // HOD: always from HodProfile (never from client)
  // Coordinator: must supply departmentId in the payload
  let departmentId;
  if (isHod && !isCoordinator) {
    departmentId = await resolveHodDepartmentId(actor.id);
  } else if (isCoordinator) {
    if (!payload.departmentId) {
      throw new AppError('departmentId is required for Coordinator', {
        status: 422,
        code: 'VALIDATION_ERROR',
      });
    }
    departmentId = payload.departmentId;
  } else {
    throw new AppError('Insufficient permissions to create students', {
      status: 403,
      code: 'FORBIDDEN',
    });
  }

  await assertDepartmentExists(departmentId);

  // ── Generate activation token ────────────────────────────────────────────
  // No password validation needed - user will set password after activation
  const activationToken = generateActivationToken();
  const activationTokenExpiry = getActivationTokenExpiry();

  // ── Uniqueness checks ────────────────────────────────────────────────────
  const [existingEmail, existingStudentId] = await Promise.all([
    prisma.user.findUnique({
      where: { email },
      select: { id: true },
    }),
    prisma.studentProfile.findUnique({
      where: { studentId: payload.studentId },
      select: { id: true },
    }),
  ]);

  if (existingEmail) {
    throw new AppError('Email address is already registered', {
      status: 409,
      code: 'CONFLICT',
    });
  }
  if (existingStudentId) {
    throw new AppError(`Student ID "${payload.studentId}" is already registered`, {
      status: 409,
      code: 'CONFLICT',
    });
  }

  // ── Temporary placeholder password ───────────────────────────────────────
  // User must activate account via email to set real password
  const passwordHash = await hashPassword(crypto.randomBytes(32).toString('hex'));

  // ── Atomic creation ──────────────────────────────────────────────────────
  const profile = await prisma.$transaction(async (tx) => {
    const role = await tx.role.findUnique({
      where: { role: 'STUDENT' },
      select: { id: true },
    });
    if (!role) {
      throw new AppError('STUDENT role is not seeded', {
        status: 500,
        code: 'INTERNAL_ERROR',
      });
    }

    const user = await tx.user.create({
      data: {
        firstName:   payload.firstName,
        lastName:    payload.lastName,
        email,
        phone:       payload.phone || null,
        passwordHash,
        // Activation fields
        isActivated: false,
        activationToken,
        activationTokenExpiry,
        // null → mustChangePassword = true after activation
        passwordChangedAt: null,
        isActive: true,
        roleAssignments: { create: { roleId: role.id } },
      },
    });

    return tx.studentProfile.create({
      data: {
        userId:        user.id,
        studentId:     payload.studentId,
        departmentId,
        programName:   payload.programName,
        academicLevel: payload.academicLevel,
        gender:        payload.gender || null,
        phone:         payload.phone  || null,
      },
      select: STUDENT_SELECT,
    });
  });

  await writeAuditLog({
    userId:     actor.id,
    action:     AuditAction.ACCOUNT_CREATED ?? 'STUDENT_CREATED',
    entityType: 'StudentProfile',
    entityId:   profile.id,
    newValue: {
      studentId:    profile.studentId,
      email:        profile.user.email,
      departmentId,
      createdByRole: isHod && !isCoordinator ? 'HOD' : 'COORDINATOR',
    },
    ipAddress:  req?.ip,
    userAgent:  req?.headers?.['user-agent'],
  });

  // Send activation email
  let activationEmailSent = false;
  try {
    const fullName = `${payload.firstName} ${payload.lastName}`;
    await emailService.sendActivationEmail(email, fullName, activationToken);
    activationEmailSent = true;
  } catch (emailError) {
    // Log email failure but don't block account creation
    logger.error(`Failed to send activation email to ${email}:`, emailError);
    // Account remains created; the response lets the coordinator retry delivery.
  }

  return { ...profile, activationEmailSent };
}

// ── LIST (dept-scoped for HOD, all for Coordinator) ───────────────────────────

export async function listStudents(actor, query) {
  const prisma = getPrisma();
  const roles         = actor.roles || [];
  const isCoordinator = roles.includes('COORDINATOR');
  const isHod         = roles.includes('HOD') && !isCoordinator;

  const page  = query.page  ?? 1;
  const limit = query.limit ?? 20;

  // HOD: always locked to own department
  let departmentId = query.departmentId;
  if (isHod) {
    departmentId = await resolveHodDepartmentId(actor.id);
  }

  const where = {
    ...(departmentId ? { departmentId } : {}),
    ...(query.academicLevel ? { academicLevel: query.academicLevel } : {}),
    ...(query.isActive !== undefined
      ? { user: { isActive: query.isActive } }
      : {}),
  };

  if (query.search) {
    where.OR = [
      { user: { firstName: { contains: query.search } } },
      { user: { lastName:  { contains: query.search } } },
      { user: { email:     { contains: query.search } } },
      { studentId: { contains: query.search } },
    ];
  }

  const allowedSort = ['firstName', 'lastName', 'studentId', 'createdAt'];
  const sortBy    = allowedSort.includes(query.sortBy) ? query.sortBy : 'createdAt';
  const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';

  const orderBy = sortBy === 'firstName' || sortBy === 'lastName'
    ? [{ user: { [sortBy]: sortOrder } }]
    : [{ [sortBy]: sortOrder }];

  const [rows, total] = await Promise.all([
    prisma.studentProfile.findMany({
      where,
      select: STUDENT_SELECT,
      orderBy,
      skip:  (page - 1) * limit,
      take:  limit,
    }),
    prisma.studentProfile.count({ where }),
  ]);

  return { items: rows, meta: getPaginationMeta(total, page, limit) };
}

export default { createStudent, listStudents };
