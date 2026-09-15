import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { writeAuditLog, AuditAction } from './auditService.js';

/**
 * Department management service (Phase A — System-fix).
 *
 * Only COORDINATOR can write departments (DEPARTMENT_MANAGE permission).
 * HOD can only READ departments (their own via HodProfile, others via catalog).
 * All authenticated users can read the catalog list.
 *
 * Security: departmentId is NEVER accepted from the client for scope;
 * always derived from the authenticated user's HodProfile or route params
 * after authorization.
 */

const ALLOWED_SORT = ['name', 'code', 'createdAt'];

// ─── List ─────────────────────────────────────────────────────────────────────

export async function listDepartments({ page = 1, limit = 20, search, isActive, sortBy = 'name', sortOrder = 'asc' } = {}) {
  const prisma = getPrisma();
  const where = {};
  if (isActive !== undefined) where.isActive = isActive;
  if (search) where.OR = [
    { name: { contains: search } },
    { code: { contains: search } },
  ];

  const [rows, total] = await Promise.all([
    prisma.department.findMany({
      where,
      orderBy: buildSortedOrder(sortBy, sortOrder, ALLOWED_SORT, 'name'),
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true, name: true, code: true, description: true,
        isActive: true, createdAt: true, updatedAt: true,
        _count: {
          select: { students: true, academicSupervisors: true, placements: true },
        },
      },
    }),
    prisma.department.count({ where }),
  ]);

  return { rows, meta: getPaginationMeta(page, limit, total) };
}

// ─── Get one ──────────────────────────────────────────────────────────────────

export async function getDepartment(id) {
  const prisma = getPrisma();
  const dept = await prisma.department.findUnique({
    where: { id },
    include: {
      hods: {
        where: { isActive: true },
        include: { user: { select: { id: true, firstName: true, lastName: true, email: true } } },
      },
      _count: {
        select: { students: true, academicSupervisors: true, placements: true },
      },
    },
  });
  if (!dept) throw new AppError('Department not found', { status: 404, code: 'NOT_FOUND' });
  return dept;
}

// ─── Create ───────────────────────────────────────────────────────────────────

export async function createDepartment(data, req) {
  const prisma = getPrisma();

  // Check code uniqueness
  const existing = await prisma.department.findUnique({ where: { code: data.code } });
  if (existing) throw new AppError('A department with this code already exists', { status: 409, code: 'CONFLICT' });

  const dept = await prisma.department.create({
    data: {
      name: data.name,
      code: data.code.toUpperCase(),
      description: data.description ?? null,
      isActive: true,
    },
  });

  await writeAuditLog({
    userId: req.user.id,
    action: AuditAction.DEPARTMENT_CREATED,
    entityType: 'Department',
    entityId: dept.id,
    newValue: JSON.stringify({ name: dept.name, code: dept.code }),
    ipAddress: req.ip,
    userAgent: req.headers?.['user-agent'],
  });

  return dept;
}

// ─── Update ───────────────────────────────────────────────────────────────────

export async function updateDepartment(id, data, req) {
  const prisma = getPrisma();

  const dept = await prisma.department.findUnique({ where: { id } });
  if (!dept) throw new AppError('Department not found', { status: 404, code: 'NOT_FOUND' });

  // If code is being changed, check uniqueness
  if (data.code && data.code.toUpperCase() !== dept.code) {
    const conflict = await prisma.department.findUnique({ where: { code: data.code.toUpperCase() } });
    if (conflict) throw new AppError('A department with this code already exists', { status: 409, code: 'CONFLICT' });
  }

  const oldValue = JSON.stringify({ name: dept.name, code: dept.code, isActive: dept.isActive });

  const updated = await prisma.department.update({
    where: { id },
    data: {
      ...(data.name       !== undefined && { name: data.name }),
      ...(data.code       !== undefined && { code: data.code.toUpperCase() }),
      ...(data.description !== undefined && { description: data.description }),
      ...(data.isActive   !== undefined && { isActive: data.isActive }),
    },
  });

  await writeAuditLog({
    userId: req.user.id,
    action: AuditAction.DEPARTMENT_UPDATED,
    entityType: 'Department',
    entityId: id,
    oldValue,
    newValue: JSON.stringify({ name: updated.name, code: updated.code, isActive: updated.isActive }),
    ipAddress: req.ip,
    userAgent: req.headers?.['user-agent'],
  });

  return updated;
}
