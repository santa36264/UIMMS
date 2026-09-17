import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { getCompanySupervisorProfileForUser } from './stage12Scopes.js';
import { writeAuditLog, AuditAction } from './auditService.js';

/**
 * Internship Opportunity service (Master Fixation).
 *
 * Students and supervisors can browse OPEN opportunities; creation/editing is
 * limited to COORDINATOR / HOD / COMPANY_SUPERVISOR. A company supervisor may
 * only create/edit opportunities for their own organization (the org id is
 * resolved server-side from the authenticated profile — never from req.body).
 */

const SELECT = {
  id: true,
  organizationId: true,
  title: true,
  description: true,
  departmentId: true,
  availableSlots: true,
  startDate: true,
  endDate: true,
  applicationDeadline: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  organization: { select: { id: true, name: true, city: true } },
  department: { select: { id: true, name: true, code: true } },
};

function auditCtx(req) {
  return { ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'] };
}

function canManage(roles) {
  return ['COORDINATOR', 'HOD', 'COMPANY_SUPERVISOR'].some((r) => roles.includes(r));
}

async function resolveOwnedOrganization(user) {
  if (user.roles.includes('COMPANY_SUPERVISOR')) {
    return getCompanySupervisorProfileForUser(user.id);
  }
  return null;
}

export async function listOpportunities({ query }) {
  const prisma = getPrisma();
  const { search, organizationId, departmentId, status, page, limit, sortBy, sortOrder } = query;

  const where = {};
  if (search) where.title = { contains: search };
  if (organizationId) where.organizationId = organizationId;
  if (departmentId) where.departmentId = departmentId;
  if (status) where.status = status;

  const order = buildSortedOrder(sortBy, sortOrder, ['createdAt', 'title', 'applicationDeadline']);
  const total = await prisma.internshipOpportunity.count({ where });
  const items = await prisma.internshipOpportunity.findMany({
    where,
    skip: (page - 1) * limit,
    take: limit,
    orderBy: order,
    select: SELECT,
  });
  return { items, meta: getPaginationMeta(total, page, limit) };
}

export async function getOpportunity(id) {
  const prisma = getPrisma();
  const opportunity = await prisma.internshipOpportunity.findUnique({
    where: { id },
    select: SELECT,
  });
  if (!opportunity) {
    throw new AppError('Opportunity not found', { status: 404, code: 'NOT_FOUND' });
  }
  return opportunity;
}

export async function createOpportunity({ user, payload, req }) {
  const prisma = getPrisma();
  const roles = user.roles || [];
  if (!canManage(roles)) {
    throw new AppError('Forbidden', { status: 403, code: 'FORBIDDEN' });
  }

  let organizationId = payload.organizationId;
  if (roles.includes('COMPANY_SUPERVISOR')) {
    const profile = await getCompanySupervisorProfileForUser(user.id);
    if (organizationId && organizationId !== profile.organizationId) {
      throw new AppError('Company supervisors can only post for their own organization', {
        status: 403,
        code: 'FORBIDDEN',
      });
    }
    organizationId = profile.organizationId;
  }

  const organization = await prisma.organization.findUnique({ where: { id: organizationId } });
  if (!organization) {
    throw new AppError('Organization not found', { status: 404, code: 'NOT_FOUND' });
  }

  const opportunity = await prisma.internshipOpportunity.create({
    data: {
      organizationId,
      title: payload.title,
      description: payload.description ?? null,
      departmentId: payload.departmentId ?? null,
      availableSlots: payload.availableSlots,
      startDate: payload.startDate,
      endDate: payload.endDate,
      applicationDeadline: payload.applicationDeadline ?? null,
      status: payload.status,
    },
    select: SELECT,
  });
  return opportunity;
}

export async function updateOpportunity({ user, id, payload, req }) {
  const prisma = getPrisma();
  const roles = user.roles || [];
  if (!canManage(roles)) {
    throw new AppError('Forbidden', { status: 403, code: 'FORBIDDEN' });
  }

  const existing = await prisma.internshipOpportunity.findUnique({ where: { id }, select: SELECT });
  if (!existing) {
    throw new AppError('Opportunity not found', { status: 404, code: 'NOT_FOUND' });
  }

  if (roles.includes('COMPANY_SUPERVISOR')) {
    const profile = await getCompanySupervisorProfileForUser(user.id);
    if (existing.organizationId !== profile.organizationId) {
      throw new AppError('Opportunity not found', { status: 404, code: 'NOT_FOUND' });
    }
  }

  const data = {};
  if (payload.title !== undefined) data.title = payload.title;
  if (payload.description !== undefined) data.description = payload.description;
  if (payload.departmentId !== undefined) data.departmentId = payload.departmentId;
  if (payload.availableSlots !== undefined) data.availableSlots = payload.availableSlots;
  if (payload.startDate !== undefined) data.startDate = payload.startDate;
  if (payload.endDate !== undefined) data.endDate = payload.endDate;
  if (payload.applicationDeadline !== undefined) data.applicationDeadline = payload.applicationDeadline;
  if (payload.status !== undefined) data.status = payload.status;

  return prisma.internshipOpportunity.update({ where: { id }, data, select: SELECT });
}

export default { listOpportunities, getOpportunity, createOpportunity, updateOpportunity };

// ─── Phase H: Stipend/allowance helpers ──────────────────────────────────────

export async function getStipend(opportunityId) {
  const prisma = getPrisma();
  const opp = await prisma.internshipOpportunity.findUnique({ where: { id: opportunityId } });
  if (!opp) throw new AppError('Opportunity not found', 404, 'NOT_FOUND');
  const stipend = await prisma.opportunityStipend.findUnique({ where: { opportunityId } });
  return stipend ?? null;
}

export async function upsertStipend(user, opportunityId, data) {
  if (!user.roles.some(r => ['COORDINATOR', 'HOD', 'COMPANY_SUPERVISOR'].includes(r)))
    throw new AppError('Insufficient permissions', 403, 'FORBIDDEN');
  const prisma = getPrisma();
  const opp = await prisma.internshipOpportunity.findUnique({ where: { id: opportunityId } });
  if (!opp) throw new AppError('Opportunity not found', 404, 'NOT_FOUND');

  return prisma.opportunityStipend.upsert({
    where: { opportunityId },
    create: {
      opportunityId,
      hasStipend:       data.hasStipend       ?? false,
      stipendAmount:    data.stipendAmount     ?? null,
      stipendCurrency:  data.stipendCurrency   ?? 'ETB',
      stipendFrequency: data.stipendFrequency  ?? null,
      stipendNotes:     data.stipendNotes      ?? null,
    },
    update: {
      hasStipend:       data.hasStipend       ?? false,
      stipendAmount:    data.stipendAmount     ?? null,
      stipendCurrency:  data.stipendCurrency   ?? 'ETB',
      stipendFrequency: data.stipendFrequency  ?? null,
      stipendNotes:     data.stipendNotes      ?? null,
    },
  });
}

export async function deleteStipend(user, opportunityId) {
  if (!user.roles.some(r => ['COORDINATOR', 'HOD'].includes(r)))
    throw new AppError('Insufficient permissions', 403, 'FORBIDDEN');
  const prisma = getPrisma();
  await prisma.opportunityStipend.deleteMany({ where: { opportunityId } });
}
