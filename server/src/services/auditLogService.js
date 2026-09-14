import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta } from '../utils/pagination.js';

/**
 * Audit Log read service (Master Fixation).
 *
 * AuditLog is append-only (never written through this module). COORDINATOR can
 * read all actions; HOD is department-scoped: they see their own actions plus
 * actions against placement-linked entities inside their department. Because
 * AuditLog rows carry no department column, department linkage is resolved by
 * joining the logged entity back to its placement (documented approach — the
 * rejected alternative of adding a department column to append-only logs was a
 * historical-rewrite risk).
 */

const LOG_SELECT = {
  id: true,
  userId: true,
  action: true,
  entityType: true,
  entityId: true,
  oldValue: true,
  newValue: true,
  ipAddress: true,
  userAgent: true,
  createdAt: true,
  user: { select: { id: true, firstName: true, lastName: true, email: true } },
};

const PLACEMENT_MODELS = [
  { model: 'document', entityType: 'Document' },
  { model: 'finalReport', entityType: 'FinalReport' },
  { model: 'finalResult', entityType: 'FinalResult' },
  { model: 'evaluations', entityType: 'Evaluation' },
  { model: 'supportLetter', entityType: 'SupportLetter' },
  { model: 'supervisorAssignment', entityType: 'SupervisorAssignment' },
  { model: 'dailyActivity', entityType: 'DailyActivity' },
  { model: 'weeklyReport', entityType: 'WeeklyReport' },
  { model: 'attendanceRecord', entityType: 'Attendance' },
];

/** Resolve entities inside a department that a HOD is allowed to see. */
async function resolveHodScopedEntities(prisma, departmentId) {
  const placements = await prisma.placement.findMany({
    where: { departmentId },
    select: { id: true },
  });
  const placementIds = placements.map((p) => p.id);

  const targets = placementIds.map((id) => ({ entityType: 'Placement', entityId: id }));

  for (const { model, entityType } of PLACEMENT_MODELS) {
    const rows = await prisma[model].findMany({
      where: { placementId: { in: placementIds } },
      select: { id: true },
    });
    for (const r of rows) targets.push({ entityType, entityId: r.id });
  }

  const sessions = await prisma.defenseSession.findMany({
    where: { scores: { some: { placementId: { in: placementIds } } } },
    select: { id: true },
  });
  for (const r of sessions) targets.push({ entityType: 'DefenseSession', entityId: r.id });

  const scoreRows = await prisma.evaluationScore.findMany({
    where: { evaluation: { placementId: { in: placementIds } } },
    select: { id: true },
  });
  for (const r of scoreRows) targets.push({ entityType: 'EvaluationScore', entityId: r.id });

  const requestRows = await prisma.placementRequest.findMany({
    where: { requestedDepartmentId: departmentId },
    select: { id: true },
  });
  for (const r of requestRows) targets.push({ entityType: 'PlacementRequest', entityId: r.id });

  return targets;
}

export async function listAuditLogs({ user, query }) {
  const prisma = getPrisma();
  const { userId, action, entityType, page, limit } = query;
  const roles = user.roles || [];
  const coordinator = roles.includes('COORDINATOR');
  const hodOnly = roles.includes('HOD') && !coordinator;

  const filters = [];
  if (userId) filters.push({ userId });
  if (action) filters.push({ action });
  if (entityType) filters.push({ entityType });
  const extra = Object.assign({}, ...filters);

  let where = extra;
  if (hodOnly) {
    const hodProfile = await prisma.hodProfile.findUnique({
      where: { userId: user.id },
      select: { departmentId: true, isActive: true },
    });
    if (!hodProfile || !hodProfile.isActive) {
      throw new AppError('HOD profile not found or inactive', { status: 403, code: 'FORBIDDEN' });
    }
    const scoped = await resolveHodScopedEntities(prisma, hodProfile.departmentId);
    where = {
      OR: [
        { ...extra, userId: user.id },
        ...scoped.map((s) => ({ ...extra, entityType: s.entityType, entityId: s.entityId })),
      ],
    };
  }

  const total = await prisma.auditLog.count({ where });
  const items = await prisma.auditLog.findMany({
    where,
    skip: (page - 1) * limit,
    take: limit,
    orderBy: { createdAt: 'desc' },
    select: LOG_SELECT,
  });

  return { items, meta: getPaginationMeta(total, page, limit) };
}

function escapeCsv(value) {
  if (value === null || value === undefined) return '';
  const s = typeof value === 'string' ? value : JSON.stringify(value);
  return `"${s.replace(/"/g, '""')}"`;
}

export async function exportAuditLogs({ user, query }) {
  const prisma = getPrisma();
  const { userId, action, entityType } = query;
  const roles = user.roles || [];
  const coordinator = roles.includes('COORDINATOR');
  const hodOnly = roles.includes('HOD') && !coordinator;

  const filters = [];
  if (userId) filters.push({ userId });
  if (action) filters.push({ action });
  if (entityType) filters.push({ entityType });
  const extra = Object.assign({}, ...filters);

  let where = extra;
  if (hodOnly) {
    const hodProfile = await prisma.hodProfile.findUnique({
      where: { userId: user.id },
      select: { departmentId: true, isActive: true },
    });
    if (!hodProfile || !hodProfile.isActive) {
      throw new AppError('HOD profile not found or inactive', { status: 403, code: 'FORBIDDEN' });
    }
    const scoped = await resolveHodScopedEntities(prisma, hodProfile.departmentId);
    where = {
      OR: [
        { ...extra, userId: user.id },
        ...scoped.map((s) => ({ ...extra, entityType: s.entityType, entityId: s.entityId })),
      ],
    };
  }

  const rows = await prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      action: true,
      entityType: true,
      entityId: true,
      createdAt: true,
      ipAddress: true,
      user: { select: { firstName: true, lastName: true, email: true } },
    },
  });

  const header = ['id', 'action', 'entityType', 'entityId', 'actor', 'email', 'ipAddress', 'createdAt'];
  const lines = [header.map(escapeCsv).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.id,
        r.action,
        r.entityType,
        r.entityId,
        `${r.user?.firstName ?? ''} ${r.user?.lastName ?? ''}`.trim(),
        r.user?.email ?? '',
        r.ipAddress ?? '',
        r.createdAt.toISOString(),
      ]
        .map(escapeCsv)
        .join(',')
    );
  }
  return lines.join('\n');
}

export default { listAuditLogs, exportAuditLogs };