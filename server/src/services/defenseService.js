import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta, buildSortedOrder } from '../utils/pagination.js';
import { writeAuditLog, AuditAction } from './auditService.js';
import {
  notifyDefenseScheduled,
  notifyDefenseUpdated,
  notifyDefenseCompleted,
  notifyDefenseCancelled,
  notifyDefensePanelMemberAdded,
} from './notificationService.js';
import {
  isManager,
  getHodProfileForUser,
  getStudentProfileForUser,
  getAcademicSupervisorProfileForUser,
  loadPlacement,
} from './stage12Scopes.js';

/**
 * Stage 14 — Defense Management & Digital Defense Assessment.
 *
 * Responsibilities:
 *  - Defense session lifecycle (SCHEDULED -> IN_PROGRESS -> COMPLETED / CANCELLED)
 *  - Panel membership management (coordinator / HOD, department-scoped)
 *  - Defense score entry by panel members (identity ALWAYS derived server-side)
 *  - Department isolation (Stage 11 HOD security architecture preserved)
 *  - Append-only audit logging for every defense event
 *
 * Stage boundary: this module NEVER computes final grades, never touches
 * FinalResult / GradeConfiguration, and never applies a weighting scheme.
 * Session-level `maxScore` (if configured) is the authoritative score ceiling.
 */

const EDITABLE_STATUSES = ['SCHEDULED', 'IN_PROGRESS'];
const PANEL_ELIGIBLE_ROLES = ['ACADEMIC_SUPERVISOR', 'COORDINATOR', 'HOD'];

const AY_SELECT = { select: { id: true, name: true } };
const DEPT_SELECT = { select: { id: true, name: true, code: true } };
const USER_BASIC = { select: { id: true, firstName: true, lastName: true, email: true } };

const SESSION_BASE_SELECT = {
  id: true,
  academicYearId: true,
  departmentId: true,
  defenseDate: true,
  location: true,
  maxScore: true,
  status: true,
  createdAt: true,
  updatedAt: true,
};

const SESSION_LIST_SELECT = {
  ...SESSION_BASE_SELECT,
  academicYear: AY_SELECT,
  department: DEPT_SELECT,
  _count: { select: { panelMembers: true, scores: true } },
};

const SESSION_DETAIL_SELECT = {
  ...SESSION_BASE_SELECT,
  academicYear: AY_SELECT,
  department: DEPT_SELECT,
  panelMembers: {
    select: { id: true, role: true, createdAt: true, user: USER_BASIC },
    orderBy: { createdAt: 'asc' },
  },
};

// ============================================================
// INTERNAL HELPERS
// ============================================================

function notFound() {
  return new AppError('Defense session not found', { status: 404, code: 'NOT_FOUND' });
}

function forbidden(message = 'Access denied') {
  return new AppError(message, { status: 403, code: 'FORBIDDEN' });
}

function unprocessable(message) {
  return new AppError(message, { status: 422, code: 'VALIDATION_ERROR' });
}

async function loadSession(id, select = SESSION_DETAIL_SELECT) {
  const prisma = getPrisma();
  const session = await prisma.defenseSession.findUnique({ where: { id }, select });
  if (!session) throw notFound();
  return session;
}

/**
 * Enforces the Manager scope for a defense session resource.
 * - COORDINATOR: any department.
 * - HOD: own department only (Stage 11 HOD security architecture).
 */
async function assertSessionManagerScope(user, departmentId) {
  if (!isManager(user)) throw forbidden('Insufficient permissions for defense management');
  if (user.roles.includes('HOD')) {
    const hodProfile = await getHodProfileForUser(user);
    if (hodProfile.departmentId !== departmentId) {
      throw forbidden('Access denied: defense session belongs to a different department');
    }
  }
}

/**
 * Read-scope check for a loaded defense session.
 * - Managers (HOD department-scoped, coordinator global): allowed.
 * - STUDENT: only sessions that already hold a defense score for their placement.
 * - ACADEMIC_SUPERVISOR: only sessions where they are a panel member OR where
 *   they supervise an APPROVED placement that has been scored in the session.
 * - Everyone else (incl. COMPANY_SUPERVISOR): treated as non-existent -> 404.
 */
async function assertCanReadSession(session, user) {
  const prisma = getPrisma();
  if (isManager(user)) {
    if (user.roles.includes('HOD')) {
      const hodProfile = await getHodProfileForUser(user);
      if (hodProfile.departmentId !== session.departmentId) {
        throw forbidden('Access denied: defense session belongs to a different department');
      }
    }
    return;
  }
  if (user.roles.includes('STUDENT')) {
    const studentProfile = await getStudentProfileForUser(user.id);
    const match = await prisma.defenseScore.count({
      where: { defenseSessionId: session.id, placement: { studentId: studentProfile.id } },
    });
    if (match === 0) throw notFound();
    return;
  }
  if (user.roles.includes('ACADEMIC_SUPERVISOR')) {
    const academicProfile = await getAcademicSupervisorProfileForUser(user.id);
    const isPanelMember = await prisma.defensePanelMember.count({
      where: { defenseSessionId: session.id, userId: user.id },
    });
    const supervisesScored = await prisma.defenseScore.count({
      where: {
        defenseSessionId: session.id,
        placement: {
          supervisorAssignments: { some: { academicSupervisorId: academicProfile.id, status: 'APPROVED' } },
        },
      },
    });
    if (isPanelMember === 0 && supervisesScored === 0) throw notFound();
    return;
  }
  throw notFound();
}

function assertEditable(session) {
  if (!EDITABLE_STATUSES.includes(session.status)) {
    throw unprocessable(`Defense session is ${session.status}; it cannot be modified in this state`);
  }
}

function validateScoreRange(session, score) {
  if (score < 0) {
    throw unprocessable('Score cannot be negative');
  }
  if (session.maxScore != null && score > session.maxScore) {
    throw unprocessable(`Score cannot exceed the session maximum of ${session.maxScore}`);
  }
}

// ============================================================
// SESSIONS
// ============================================================

export async function listSessions(user, query) {
  const prisma = getPrisma();
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;

  // Company supervisors and other non-defense roles have no defense visibility.
  if (user.roles.includes('COMPANY_SUPERVISOR') && !isManager(user)) {
    return { items: [], meta: getPaginationMeta(0, page, limit) };
  }

  const where = {};
  if (query.status) where.status = query.status;
  if (query.academicYearId) where.academicYearId = query.academicYearId;
  if (query.dateFrom) where.defenseDate = { ...(where.defenseDate || {}), gte: new Date(query.dateFrom) };
  if (query.dateTo) where.defenseDate = { ...(where.defenseDate || {}), lte: new Date(query.dateTo) };

  if (isManager(user)) {
    if (user.roles.includes('HOD')) {
      const hodProfile = await getHodProfileForUser(user);
      where.departmentId = hodProfile.departmentId;
    } else if (query.departmentId) {
      where.departmentId = query.departmentId;
    }
  } else if (user.roles.includes('STUDENT')) {
    const studentProfile = await getStudentProfileForUser(user.id);
    where.scores = { some: { placement: { studentId: studentProfile.id } } };
  } else if (user.roles.includes('ACADEMIC_SUPERVISOR')) {
    const academicProfile = await getAcademicSupervisorProfileForUser(user.id);
    where.OR = [
      { panelMembers: { some: { userId: user.id } } },
      {
        scores: {
          some: {
            placement: {
              supervisorAssignments: { some: { academicSupervisorId: academicProfile.id, status: 'APPROVED' } },
            },
          },
        },
      },
    ];
  } else {
    return { items: [], meta: getPaginationMeta(0, page, limit) };
  }

  const orderBy = buildSortedOrder(query.sortBy, query.sortOrder, ['defenseDate', 'createdAt', 'status'], 'defenseDate');
  const skip = (page - 1) * limit;

  const [total, items] = await Promise.all([
    prisma.defenseSession.count({ where }),
    prisma.defenseSession.findMany({ where, select: SESSION_LIST_SELECT, orderBy, skip, take: limit }),
  ]);

  return { items, meta: getPaginationMeta(total, page, limit) };
}

export async function getSession(id, user) {
  const session = await loadSession(id);
  await assertCanReadSession(session, user);
  return session;
}

export async function createSession(body, user, req) {
  const prisma = getPrisma();
  await assertSessionManagerScope(user, body.departmentId);

  const [academicYear, department] = await Promise.all([
    prisma.academicYear.findUnique({ where: { id: body.academicYearId }, select: { id: true } }),
    prisma.department.findUnique({ where: { id: body.departmentId }, select: { id: true } }),
  ]);
  if (!academicYear) {
    throw new AppError('Academic year not found', { status: 404, code: 'NOT_FOUND' });
  }
  if (!department) {
    throw new AppError('Department not found', { status: 404, code: 'NOT_FOUND' });
  }

  const session = await prisma.defenseSession.create({
    data: {
      academicYearId: body.academicYearId,
      departmentId: body.departmentId,
      defenseDate: new Date(body.defenseDate),
      location: body.location ?? null,
      maxScore: body.maxScore ?? null,
      status: 'SCHEDULED',
    },
    select: SESSION_DETAIL_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.DEFENSE_SESSION_CREATED,
    entityType: 'DefenseSession',
    entityId: session.id,
    newValue: {
      departmentId: session.departmentId,
      academicYearId: session.academicYearId,
      defenseDate: session.defenseDate,
      maxScore: session.maxScore,
    },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  await notifyDefenseScheduled(session);

  return session;
}

export async function updateSession(id, body, user, req) {
  const prisma = getPrisma();
  const session = await loadSession(id);
  await assertSessionManagerScope(user, session.departmentId);
  assertEditable(session);

  const updated = await prisma.defenseSession.update({
    where: { id },
    data: {
      ...(body.defenseDate !== undefined ? { defenseDate: new Date(body.defenseDate) } : {}),
      ...(body.location !== undefined ? { location: body.location } : {}),
      ...(body.maxScore !== undefined ? { maxScore: body.maxScore } : {}),
    },
    select: SESSION_DETAIL_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.DEFENSE_SESSION_UPDATED,
    entityType: 'DefenseSession',
    entityId: id,
    oldValue: {
      defenseDate: session.defenseDate,
      location: session.location,
      maxScore: session.maxScore,
    },
    newValue: {
      defenseDate: updated.defenseDate,
      location: updated.location,
      maxScore: updated.maxScore,
    },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  await notifyDefenseUpdated(updated);

  return updated;
}

const TRANSITION_ACTION = {
  IN_PROGRESS: { action: AuditAction.DEFENSE_STARTED, message: 'Defense session started' },
  COMPLETED: { action: AuditAction.DEFENSE_COMPLETED, message: 'Defense session completed' },
  CANCELLED: { action: AuditAction.DEFENSE_CANCELLED, message: 'Defense session cancelled' },
};

export async function transitionDefense(id, toStatus, user, req) {
  const prisma = getPrisma();
  const session = await loadSession(id);
  await assertSessionManagerScope(user, session.departmentId);

  let allowedFrom = [];
  if (toStatus === 'IN_PROGRESS') allowedFrom = ['SCHEDULED'];
  else if (toStatus === 'COMPLETED') allowedFrom = ['IN_PROGRESS'];
  else if (toStatus === 'CANCELLED') allowedFrom = ['SCHEDULED', 'IN_PROGRESS'];

  if (!allowedFrom.includes(session.status)) {
    throw unprocessable(`Cannot move a ${session.status} defense session to ${toStatus}`);
  }

  const updated = await prisma.defenseSession.update({
    where: { id },
    data: { status: toStatus },
    select: SESSION_DETAIL_SELECT,
  });

  const meta = TRANSITION_ACTION[toStatus];
  await writeAuditLog({
    userId: user.id,
    action: meta.action,
    entityType: 'DefenseSession',
    entityId: id,
    oldValue: { status: session.status },
    newValue: { status: toStatus },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  if (toStatus === 'COMPLETED') {
    await notifyDefenseCompleted(updated);
  } else if (toStatus === 'CANCELLED') {
    await notifyDefenseCancelled(updated);
  }

  return updated;
}

// ============================================================
// PANEL MEMBERS
// ============================================================

export async function listPanelMembers(id, user) {
  const session = await loadSession(id);
  await assertCanReadSession(session, user);
  return session.panelMembers;
}

export async function addPanelMember(id, body, user, req) {
  const prisma = getPrisma();
  const session = await loadSession(id);
  await assertSessionManagerScope(user, session.departmentId);
  assertEditable(session);

  const candidate = await prisma.user.findUnique({
    where: { id: body.userId },
    select: { id: true, isActive: true, roleAssignments: { include: { role: true } } },
  });
  if (!candidate) {
    throw new AppError('User not found', { status: 404, code: 'NOT_FOUND' });
  }
  if (!candidate.isActive) {
    throw unprocessable('User is not active and cannot serve on a defense panel');
  }

  const roles = candidate.roleAssignments.map((ra) => ra.role.role);
  const isEligible = roles.some((r) => PANEL_ELIGIBLE_ROLES.includes(r));
  if (!isEligible) {
    throw unprocessable('User is not eligible to serve on a defense panel');
  }

  // Verify the eligible profile actually exists and is active.
  if (roles.includes('ACADEMIC_SUPERVISOR')) {
    const profile = await prisma.academicSupervisorProfile.findUnique({
      where: { userId: candidate.id },
      select: { isActive: true },
    });
    if (!profile || !profile.isActive) {
      throw unprocessable('Academic supervisor profile is not active');
    }
  }
  if (roles.includes('HOD')) {
    const profile = await prisma.hodProfile.findUnique({
      where: { userId: candidate.id },
      select: { isActive: true },
    });
    if (!profile || !profile.isActive) {
      throw unprocessable('HOD profile is not active');
    }
  }

  const existing = await prisma.defensePanelMember.findFirst({
    where: { defenseSessionId: id, userId: candidate.id },
    select: { id: true },
  });
  if (existing) {
    throw new AppError('User is already a panel member of this defense session', {
      status: 409,
      code: 'CONFLICT',
    });
  }

  const member = await prisma.defensePanelMember.create({
    data: { defenseSessionId: id, userId: candidate.id, role: body.role },
    select: { id: true, role: true, createdAt: true, user: USER_BASIC },
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.DEFENSE_PANEL_MEMBER_ADDED,
    entityType: 'DefensePanelMember',
    entityId: member.id,
    newValue: { defenseSessionId: id, userId: candidate.id, role: body.role },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  await notifyDefensePanelMemberAdded(session, candidate);

  return member;
}

export async function removePanelMember(id, memberId, user, req) {
  const prisma = getPrisma();
  const session = await loadSession(id);
  await assertSessionManagerScope(user, session.departmentId);
  // Blocked on finalized sessions: cascade-deleting a member would silently
  // delete their recorded scores, violating score immutability rules.
  assertEditable(session);

  const member = await prisma.defensePanelMember.findFirst({
    where: { id: memberId, defenseSessionId: id },
    select: { id: true, userId: true, role: true },
  });
  if (!member) {
    throw new AppError('Panel member not found in this defense session', {
      status: 404,
      code: 'NOT_FOUND',
    });
  }

  await prisma.defensePanelMember.delete({ where: { id: member.id } });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.DEFENSE_PANEL_MEMBER_REMOVED,
    entityType: 'DefensePanelMember',
    entityId: member.id,
    oldValue: { defenseSessionId: id, userId: member.userId, role: member.role },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return { id: member.id, removed: true };
}

// ============================================================
// DEFENSE SCORES
// ============================================================

export async function listScores(id, user) {
  const prisma = getPrisma();
  const session = await loadSession(id);
  await assertCanReadSession(session, user);

  const where = { defenseSessionId: id };

  // Students only see their own placement scores; non-member academic
  // supervisors only see scores for placements they supervise.
  if (user.roles.includes('STUDENT')) {
    const studentProfile = await getStudentProfileForUser(user.id);
    where.placement = { studentId: studentProfile.id };
  } else if (user.roles.includes('ACADEMIC_SUPERVISOR') && !isManager(user)) {
    const isPanelMember = await prisma.defensePanelMember.count({
      where: { defenseSessionId: id, userId: user.id },
    });
    if (isPanelMember === 0) {
      const academicProfile = await getAcademicSupervisorProfileForUser(user.id);
      where.placement = {
        supervisorAssignments: { some: { academicSupervisorId: academicProfile.id, status: 'APPROVED' } },
      };
    }
  }

  const scores = await prisma.defenseScore.findMany({
    where,
    select: {
      id: true,
      placementId: true,
      panelMemberId: true,
      score: true,
      comments: true,
      createdAt: true,
      updatedAt: true,
      panelMember: {
        select: { id: true, role: true, user: { select: { id: true, firstName: true, lastName: true } } },
      },
      placement: {
        select: {
          id: true,
          studentId: true,
          departmentId: true,
          student: { select: { id: true, user: { select: { firstName: true, lastName: true } } } },
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  // Per-placement defensive summary (Stage 14 §14): totalScore is the plain
  // sum of the placement's recorded defense scores. A percentage is only
  // calculated when the denominator is valid (session.maxScore configured).
  const byPlacement = new Map();
  for (const s of scores) {
    const entry = byPlacement.get(s.placementId) || { placementId: s.placementId, panelCount: 0, totalScore: 0 };
    entry.panelCount += 1;
    entry.totalScore += s.score;
    byPlacement.set(s.placementId, entry);
  }
  const totals = [...byPlacement.values()].map((t) => {
    const denominator = session.maxScore != null && t.panelCount > 0 ? session.maxScore * t.panelCount : null;
    return {
      placementId: t.placementId,
      panelCount: t.panelCount,
      totalScore: t.totalScore,
      totalMaximumScore: denominator,
      percentage: denominator ? Number(((t.totalScore / denominator) * 100).toFixed(2)) : null,
    };
  });

  return { scores, totals };
}

export async function createScore(id, body, user, req) {
  const prisma = getPrisma();
  const session = await loadSession(id);
  assertEditable(session);

  // Panel identity is ALWAYS derived server-side from the authenticated user.
  // Client-supplied panelMemberId is never accepted (mass-assignment guard).
  const membership = await prisma.defensePanelMember.findFirst({
    where: { defenseSessionId: id, userId: user.id },
    select: { id: true },
  });
  if (!membership) {
    throw forbidden('Only panel members can submit defense scores');
  }

  const placement = await loadPlacement(body.placementId);
  if (!placement) {
    throw new AppError('Placement not found', { status: 404, code: 'NOT_FOUND' });
  }
  if (placement.departmentId !== session.departmentId) {
    throw unprocessable('Placement does not belong to this defense session');
  }

  validateScoreRange(session, body.score);

  const existing = await prisma.defenseScore.findFirst({
    where: { defenseSessionId: id, placementId: body.placementId, panelMemberId: membership.id },
    select: { id: true },
  });
  if (existing) {
    throw new AppError('A score has already been recorded for this placement', {
      status: 409,
      code: 'CONFLICT',
    });
  }

  const score = await prisma.defenseScore.create({
    data: {
      defenseSessionId: id,
      placementId: body.placementId,
      panelMemberId: membership.id,
      score: body.score,
      comments: body.comments ?? null,
    },
    select: {
      id: true,
      placementId: true,
      panelMemberId: true,
      score: true,
      comments: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.DEFENSE_SCORE_CREATED,
    entityType: 'DefenseScore',
    entityId: score.id,
    newValue: { defenseSessionId: id, placementId: score.placementId, score: score.score },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return score;
}

export async function updateScore(id, scoreId, body, user, req) {
  const prisma = getPrisma();
  const session = await loadSession(id);
  assertEditable(session);

  const score = await prisma.defenseScore.findFirst({
    where: { id: scoreId, defenseSessionId: id },
    select: {
      id: true,
      placementId: true,
      panelMemberId: true,
      score: true,
      comments: true,
      panelMember: { select: { userId: true } },
    },
  });
  if (!score) {
    throw new AppError('Defense score not found', { status: 404, code: 'NOT_FOUND' });
  }

  // Only the panel member who recorded the score may edit it.
  if (score.panelMember.userId !== user.id) {
    throw forbidden('Only the recording panel member can update this score');
  }

  if (body.score !== undefined) {
    validateScoreRange(session, body.score);
  }

  const updated = await prisma.defenseScore.update({
    where: { id: score.id },
    data: {
      ...(body.score !== undefined ? { score: body.score } : {}),
      ...(body.comments !== undefined ? { comments: body.comments } : {}),
    },
    select: {
      id: true,
      placementId: true,
      panelMemberId: true,
      score: true,
      comments: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.DEFENSE_SCORE_UPDATED,
    entityType: 'DefenseScore',
    entityId: score.id,
    oldValue: { score: score.score },
    newValue: { score: updated.score },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return updated;
}

export default {
  listSessions,
  getSession,
  createSession,
  updateSession,
  transitionDefense,
  listPanelMembers,
  addPanelMember,
  removePanelMember,
  listScores,
  createScore,
  updateScore,
};