import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import {
  getStudentProfileForUser,
  getAcademicSupervisorProfileForUser,
  assertAcademicSupervisorPlacementScope,
  getCompanySupervisorProfileForUser,
  getHodProfileForUser,
  isManager,
} from './stage12Scopes.js';

/**
 * Supervision Visit service — Stage 12.
 *
 * Authorization:
 *   ACADEMIC_SUPERVISOR — create/edit own visits for APPROVED-assigned placements
 *   STUDENT             — read-only, own placement's visits
 *   COMPANY_SUPERVISOR  — read-only, org-scoped
 *   COORDINATOR         — read-only, all
 *   HOD                 — read-only, own department
 */

const VISIT_SELECT = {
  id: true,
  placementId: true,
  academicSupervisorId: true,
  visitDate: true,
  visitType: true,
  location: true,
  summary: true,
  findings: true,
  recommendations: true,
  studentPresent: true,
  companySupervisorPresent: true,
  createdAt: true,
  updatedAt: true,
};

const ALLOWED_SORT = ['visitDate', 'createdAt'];

function buildAuditCtx(req) {
  return { ipAddress: req?.ip, userAgent: req?.headers?.['user-agent'] };
}

// ─────────────────────────────────────────────────────────────────────────────
// LIST
// ─────────────────────────────────────────────────────────────────────────────

export async function listVisits(user, query) {
  const prisma = getPrisma();
  const { placementId, visitType, dateFrom, dateTo, page, limit, sortBy, sortOrder } = query;

  let where = {};
  if (placementId) where.placementId = placementId;
  if (visitType)   where.visitType = visitType;
  if (dateFrom || dateTo) {
    where.visitDate = {};
    if (dateFrom) where.visitDate.gte = new Date(dateFrom);
    if (dateTo)   where.visitDate.lte = new Date(dateTo);
  }

  if (user.roles.includes('STUDENT')) {
    const sp = await getStudentProfileForUser(user.id);
    where.placement = { studentId: sp.id };
  } else if (user.roles.includes('ACADEMIC_SUPERVISOR') && !isManager(user)) {
    const as = await getAcademicSupervisorProfileForUser(user.id);
    if (placementId) {
      await assertAcademicSupervisorPlacementScope(placementId, as.id, false);
    } else {
      where.academicSupervisorId = as.id;
    }
  } else if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    const cs = await getCompanySupervisorProfileForUser(user.id);
    if (placementId) {
      // verify placement belongs to their org
      const p = await prisma.placement.findUnique({ where: { id: placementId }, select: { organizationId: true } });
      if (!p || p.organizationId !== cs.organizationId) throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
    } else {
      where.placement = { organizationId: cs.organizationId };
    }
  } else if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
    const hod = await getHodProfileForUser(user);
    where.placement = { ...(where.placement || {}), departmentId: hod.departmentId };
  }

  const [total, items] = await prisma.$transaction([
    prisma.supervisionVisit.count({ where }),
    prisma.supervisionVisit.findMany({
      where,
      select: VISIT_SELECT,
      orderBy: buildSortedOrder(sortBy, sortOrder, ALLOWED_SORT, 'visitDate'),
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items, meta: getPaginationMeta(total, page, limit) };
}

// ─────────────────────────────────────────────────────────────────────────────
// GET ONE
// ─────────────────────────────────────────────────────────────────────────────

export async function getVisit(id, user) {
  const prisma = getPrisma();
  const visit = await prisma.supervisionVisit.findUnique({
    where: { id },
    select: { ...VISIT_SELECT, placement: { select: { id: true, studentId: true, organizationId: true, departmentId: true } } },
  });
  if (!visit) throw new AppError('Supervision visit not found', { status: 404, code: 'NOT_FOUND' });

  const p = visit.placement;
  if (user.roles.includes('STUDENT')) {
    const sp = await getStudentProfileForUser(user.id);
    if (p.studentId !== sp.id) throw new AppError('Supervision visit not found', { status: 404, code: 'NOT_FOUND' });
  } else if (user.roles.includes('ACADEMIC_SUPERVISOR') && !isManager(user)) {
    const as = await getAcademicSupervisorProfileForUser(user.id);
    // Can view if they are the visit author OR have an approved assignment
    if (visit.academicSupervisorId !== as.id) {
      await assertAcademicSupervisorPlacementScope(p.id, as.id, false);
    }
  } else if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    const cs = await getCompanySupervisorProfileForUser(user.id);
    if (p.organizationId !== cs.organizationId) throw new AppError('Supervision visit not found', { status: 404, code: 'NOT_FOUND' });
  } else if (user.roles.includes('HOD') && !user.roles.includes('COORDINATOR')) {
    const hod = await getHodProfileForUser(user);
    if (p.departmentId !== hod.departmentId) throw new AppError('Supervision visit not found', { status: 404, code: 'NOT_FOUND' });
  }

  const { placement: _, ...rest } = visit;
  return rest;
}

// ─────────────────────────────────────────────────────────────────────────────
// CREATE (ACADEMIC_SUPERVISOR only, APPROVED assignment required)
// ─────────────────────────────────────────────────────────────────────────────

export async function createVisit(body, user, req) {
  const prisma = getPrisma();
  const { placementId, visitDate, visitType, location, summary, findings, recommendations, studentPresent, companySupervisorPresent } = body;

  const as = await getAcademicSupervisorProfileForUser(user.id);
  await assertAcademicSupervisorPlacementScope(placementId, as.id, false);

  const visit = await prisma.supervisionVisit.create({
    data: {
      placementId,
      academicSupervisorId: as.id,
      visitDate: new Date(visitDate),
      visitType,
      location: location || null,
      summary: summary || null,
      findings: findings || null,
      recommendations: recommendations || null,
      studentPresent: studentPresent ?? true,
      companySupervisorPresent: companySupervisorPresent ?? false,
    },
    select: VISIT_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.SUPERVISION_VISIT_CREATED,
    entityType: 'SupervisionVisit',
    entityId: visit.id,
    newValue: { placementId, visitDate, visitType },
    ...buildAuditCtx(req),
  });

  return visit;
}

// ─────────────────────────────────────────────────────────────────────────────
// UPDATE (ACADEMIC_SUPERVISOR, own visit only)
// ─────────────────────────────────────────────────────────────────────────────

export async function updateVisit(id, body, user, req) {
  const prisma = getPrisma();

  const existing = await prisma.supervisionVisit.findUnique({
    where: { id },
    select: { id: true, academicSupervisorId: true },
  });
  if (!existing) throw new AppError('Supervision visit not found', { status: 404, code: 'NOT_FOUND' });

  const as = await getAcademicSupervisorProfileForUser(user.id);
  if (existing.academicSupervisorId !== as.id) {
    throw new AppError('Supervision visit not found', { status: 404, code: 'NOT_FOUND' });
  }

  const { visitDate, visitType, location, summary, findings, recommendations, studentPresent, companySupervisorPresent } = body;
  const data = {};
  if (visitDate !== undefined) data.visitDate = new Date(visitDate);
  if (visitType !== undefined) data.visitType = visitType;
  if (location !== undefined) data.location = location;
  if (summary !== undefined) data.summary = summary;
  if (findings !== undefined) data.findings = findings;
  if (recommendations !== undefined) data.recommendations = recommendations;
  if (studentPresent !== undefined) data.studentPresent = studentPresent;
  if (companySupervisorPresent !== undefined) data.companySupervisorPresent = companySupervisorPresent;

  const updated = await prisma.supervisionVisit.update({ where: { id }, data, select: VISIT_SELECT });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.SUPERVISION_VISIT_UPDATED,
    entityType: 'SupervisionVisit',
    entityId: id,
    newValue: data,
    ...buildAuditCtx(req),
  });

  return updated;
}

export default { listVisits, getVisit, createVisit, updateVisit };
