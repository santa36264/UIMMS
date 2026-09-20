import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import { getHodProfileForUser, getStudentProfileForUser } from './stage12Scopes.js';

/**
 * Internship Configuration service (Phase E).
 *
 * Stores configurable programme rules per department / academic year.
 * COORDINATOR: full CRUD (university-wide).
 * HOD: read own department configs only.
 * No other role may manage configurations.
 */

const ALLOWED_SORT = ['name', 'effectiveFrom', 'createdAt'];

// ─── Scope helper ────────────────────────────────────────────────────────────

async function buildScope(user) {
  if (user.roles.includes('COORDINATOR')) return {};          // all configs
  if (user.roles.includes('HOD')) {
    const hod = await getHodProfileForUser(user);             // throws 403 if inactive
    return { departmentId: hod.departmentId };
  }
  throw new AppError('Insufficient permissions', 403, 'FORBIDDEN');
}

// ─── List ─────────────────────────────────────────────────────────────────────

export async function list(user, query = {}) {
  const prisma = getPrisma();
  const scope = await buildScope(user);
  const { page = 1, limit = 20, isActive, departmentId, academicYearId, sortBy = 'effectiveFrom', sortOrder = 'desc' } = query;

  const where = { ...scope };
  if (isActive !== undefined) where.isActive = isActive;
  if (departmentId && !scope.departmentId) where.departmentId = departmentId;
  if (academicYearId) where.academicYearId = academicYearId;

  const [rows, total] = await Promise.all([
    prisma.internshipConfiguration.findMany({
      where,
      orderBy: buildSortedOrder(sortBy, sortOrder, ALLOWED_SORT, 'effectiveFrom'),
      skip: (page - 1) * limit,
      take: limit,
      include: {
        department:   { select: { id: true, name: true, code: true } },
        academicYear: { select: { id: true, name: true } },
      },
    }),
    prisma.internshipConfiguration.count({ where }),
  ]);

  return { rows, meta: getPaginationMeta(page, limit, total) };
}

// ─── Get one ──────────────────────────────────────────────────────────────────

export async function getById(user, id) {
  const prisma = getPrisma();
  const scope = await buildScope(user);
  const config = await prisma.internshipConfiguration.findFirst({
    where: { id, ...scope },
    include: {
      department:   { select: { id: true, name: true, code: true } },
      academicYear: { select: { id: true, name: true } },
    },
  });
  if (!config) throw new AppError('Configuration not found', 404, 'NOT_FOUND');
  return config;
}

// ─── Create (COORDINATOR only) ────────────────────────────────────────────────

export async function create(user, data, req) {
  if (!user.roles.includes('COORDINATOR'))
    throw new AppError('Only coordinators can create configurations', 403, 'FORBIDDEN');
  const prisma = getPrisma();

  const config = await prisma.internshipConfiguration.create({
    data: {
      name:                  data.name,
      departmentId:          data.departmentId   ?? null,
      academicYearId:        data.academicYearId ?? null,
      requiredReportTypes:   data.requiredReportTypes  ?? 'DAILY,WEEKLY',
      reportingFrequency:    data.reportingFrequency   ?? 'WEEKLY',
      requiredDocuments:     data.requiredDocuments    ? JSON.stringify(data.requiredDocuments)   : null,
      clearanceRequirements: data.clearanceRequirements ? JSON.stringify(data.clearanceRequirements) : null,
      isActive:              data.isActive ?? true,
      effectiveFrom:         new Date(data.effectiveFrom),
      effectiveTo:           data.effectiveTo ? new Date(data.effectiveTo) : null,
      createdByUserId:       user.id,
    },
    include: {
      department:   { select: { id: true, name: true } },
      academicYear: { select: { id: true, name: true } },
    },
  });

  await writeAuditLog({
    userId: user.id, action: AuditAction.INTERNSHIP_CONFIG_CREATED,
    entityType: 'InternshipConfiguration', entityId: config.id,
    newValue: JSON.stringify({ name: config.name }),
    ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'],
  });

  return config;
}

// ─── Update (COORDINATOR only) ────────────────────────────────────────────────

export async function update(user, id, data, req) {
  if (!user.roles.includes('COORDINATOR'))
    throw new AppError('Only coordinators can update configurations', 403, 'FORBIDDEN');
  const prisma = getPrisma();

  const existing = await prisma.internshipConfiguration.findUnique({ where: { id } });
  if (!existing) throw new AppError('Configuration not found', 404, 'NOT_FOUND');

  const updated = await prisma.internshipConfiguration.update({
    where: { id },
    data: {
      ...(data.name                !== undefined && { name: data.name }),
      ...(data.departmentId        !== undefined && { departmentId: data.departmentId }),
      ...(data.academicYearId      !== undefined && { academicYearId: data.academicYearId }),
      ...(data.requiredReportTypes !== undefined && { requiredReportTypes: data.requiredReportTypes }),
      ...(data.reportingFrequency  !== undefined && { reportingFrequency: data.reportingFrequency }),
      ...(data.requiredDocuments   !== undefined && { requiredDocuments: JSON.stringify(data.requiredDocuments) }),
      ...(data.clearanceRequirements !== undefined && { clearanceRequirements: JSON.stringify(data.clearanceRequirements) }),
      ...(data.isActive            !== undefined && { isActive: data.isActive }),
      ...(data.effectiveFrom       !== undefined && { effectiveFrom: new Date(data.effectiveFrom) }),
      ...(data.effectiveTo         !== undefined && { effectiveTo: data.effectiveTo ? new Date(data.effectiveTo) : null }),
    },
  });

  await writeAuditLog({
    userId: user.id, action: AuditAction.INTERNSHIP_CONFIG_UPDATED,
    entityType: 'InternshipConfiguration', entityId: id,
    ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'],
  });

  return updated;
}

/**
 * Returns the best-matching active configuration for a given placement.
 * Priority: department+year match → department-only → year-only → global.
 */
export async function resolveForPlacement(departmentId, academicYearId) {
  const prisma = getPrisma();
  const now = new Date();

  const candidates = await prisma.internshipConfiguration.findMany({
    where: {
      isActive: true,
      effectiveFrom: { lte: now },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
    },
    orderBy: { effectiveFrom: 'desc' },
  });

  // Pick best match
  const byBoth   = candidates.find(c => c.departmentId === departmentId && c.academicYearId === academicYearId);
  const byDept   = candidates.find(c => c.departmentId === departmentId && !c.academicYearId);
  const byYear   = candidates.find(c => !c.departmentId && c.academicYearId === academicYearId);
  const global   = candidates.find(c => !c.departmentId && !c.academicYearId);

  return byBoth ?? byDept ?? byYear ?? global ?? null;
}

/**
 * Student self-surface: the effective reporting requirements that apply to
 * the AUTHENTICATED student's own placement.
 *
 * Security:
 *  - STUDENT role only; anything else → 403.
 *  - Student is derived from the authenticated session (user.id) — never from
 *    client input. No studentId / departmentId / configurationId is accepted.
 *  - Placement → departmentId + academicYearId are resolved server-side and
 *    are authoritative; the student cannot choose or filter them.
 *  - Applicable configuration is resolved with the EXISTING resolveForPlacement
 *    policy (byBoth → byDept → byYear → global). No new policy invented.
 *  - The response contains ONLY student-facing reporting requirements:
 *    requiredReportTypes + reportingFrequency. Administrative fields
 *    (requiredDocuments, clearanceRequirements, etc.) are NOT exposed.
 *
 * Returns:
 *  - { configured: true, ...reporting fields } when an active applicable
 *    configuration exists.
 *  - { configured: false, reason: 'NOT_CONFIGURED' } when none applies — the
 *    UI must never silently assume a default frequency.
 */
export async function getEffectiveConfigForStudent(user, req) {
  const prisma = getPrisma();
  if (!user?.roles?.includes('STUDENT'))
    throw new AppError('Only students can view their own reporting requirements', { status: 403, code: 'FORBIDDEN' });

  // 1. AuthZ: resolve the student profile server-side from the session.
  const sp = await getStudentProfileForUser(user.id); // throws 403 if absent

  // 2. AuthZ: resolve the student's own active placement (server-side).
  const placement = await prisma.placement.findFirst({
    where: { studentId: sp.id, status: 'ACTIVE' },
    orderBy: { createdAt: 'desc' },
    select: { id: true, departmentId: true, academicYearId: true },
  });
  if (!placement)
    return { configured: false, reason: 'NOT_CONFIGURED', placement: null };

  // 3. Resolution: reuse existing policy (no new invention).
  const config = await resolveForPlacement(placement.departmentId, placement.academicYearId);
  if (!config || !config.isActive)
    return { configured: false, reason: 'NOT_CONFIGURED', placement: { id: placement.id } };

  return {
    configured: true,
    internshipConfigurationId: config.id,
    name:            config.name,
    requiredReportTypes: (config.requiredReportTypes || '')
      .split(',')
      .map((t) => t.trim().toUpperCase())
      .filter(Boolean),
    reportingFrequency: config.reportingFrequency || null,
    effectiveFrom:   config.effectiveFrom,
    effectiveTo:     config.effectiveTo ?? null,
    placement:       { id: placement.id },
  };
}
