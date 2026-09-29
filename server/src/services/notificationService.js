import getPrisma from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getPaginationMeta } from '../utils/pagination.js';
import logger from '../utils/logger.js';
import { writeAuditLog, AuditAction } from './auditService.js';

/**
 * Stage 16 — Notifications & Communication.
 *
 * All notifications are generated server-side from authoritative workflow
 * events. Recipients are derived from database relationships — NEVER from
 * client input. Notifications are informational: receiving one never grants
 * access to the referenced resource; the normal resource authorization checks
 * still apply when the user opens the linked record.
 *
 * The existing Notification model has NO related-entity columns and NO unique
 * constraints, so related-resource references are NOT stored on the row
 * (documented limitation — see docs/implementation/stage-16.md).
 * Duplicate prevention is handled at the workflow layer: notifiers only run
 * after a state transition actually succeeds, and idempotent/rejected retries
 * never reach the notifier.
 *
 * Delivery model (post-commit, failure-tolerant):
 *  - Notifiers run AFTER the business transaction / audit commit.
 *  - Every notifier is wrapped so a failure is logged and never breaks the
 *    underlying workflow (mirrors writeAuditLog semantics).
 *  - Email/SMS delivery is NOT implemented in this stage (in-app only).
 */

// ============================================================
// NOTIFICATION TYPES
// ============================================================
// Only events that actually exist in Stages 08–15 are represented.
// All values fit the Notification.type VarChar(50).

export const NotificationType = {
  PLACEMENT_REQUEST_SUBMITTED: 'PLACEMENT_REQUEST_SUBMITTED',
  PLACEMENT_REQUEST_APPROVED: 'PLACEMENT_REQUEST_APPROVED',
  PLACEMENT_REQUEST_REJECTED: 'PLACEMENT_REQUEST_REJECTED',
  SUPPORT_LETTER_GENERATED: 'SUPPORT_LETTER_GENERATED',
  ACCEPTANCE_SUBMITTED: 'ACCEPTANCE_SUBMITTED',
  ACCEPTANCE_VERIFIED: 'ACCEPTANCE_VERIFIED',
  ACCEPTANCE_REJECTED: 'ACCEPTANCE_REJECTED',
  PLACEMENT_ACTIVATED: 'PLACEMENT_ACTIVATED',
  SUPERVISOR_ASSIGNMENT_PROPOSED: 'SUPERVISOR_ASSIGNMENT_PROPOSED',
  SUPERVISOR_ASSIGNMENT_APPROVED: 'SUPERVISOR_ASSIGNMENT_APPROVED',
  SUPERVISOR_ASSIGNMENT_REJECTED: 'SUPERVISOR_ASSIGNMENT_REJECTED',
  SUPERVISOR_ASSIGNMENT_ADJUSTED: 'SUPERVISOR_ASSIGNMENT_ADJUSTED',
  WEEKLY_REPORT_SUBMITTED: 'WEEKLY_REPORT_SUBMITTED',
  WEEKLY_REPORT_RETURNED: 'WEEKLY_REPORT_RETURNED',
  WEEKLY_REPORT_APPROVED: 'WEEKLY_REPORT_APPROVED',
  EVALUATION_SUBMITTED: 'EVALUATION_SUBMITTED',
  EVALUATION_PUBLISHED: 'EVALUATION_PUBLISHED',
  DEFENSE_SCHEDULED: 'DEFENSE_SCHEDULED',
  DEFENSE_UPDATED: 'DEFENSE_UPDATED',
  DEFENSE_COMPLETED: 'DEFENSE_COMPLETED',
  DEFENSE_CANCELLED: 'DEFENSE_CANCELLED',
  DEFENSE_PANEL_MEMBER_ADDED: 'DEFENSE_PANEL_MEMBER_ADDED',
  FINAL_RESULT_CALCULATED: 'FINAL_RESULT_CALCULATED',
};

// ============================================================
// LOW-LEVEL RECORD CREATION (failure-tolerant)
// ============================================================

/**
 * Create notification rows. Never throws; a failure is logged and the
 * underlying workflow is left untouched (documented in stage-16.md §15/§21).
 * Duplicate user IDs within one batch are collapsed (one notification/user).
 */
async function createNotifications(notifications) {
  if (!notifications || notifications.length === 0) return 0;

  const seen = new Set();
  const rows = [];
  for (const n of notifications) {
    if (!n.userId || seen.has(n.userId)) continue;
    seen.add(n.userId);
    rows.push({
      userId: n.userId,
      type: n.type,
      title: n.title,
      message: n.message,
    });
  }
  if (rows.length === 0) return 0;

  try {
    const prisma = getPrisma();
    const result = await prisma.notification.createMany({ data: rows });
    return result.count;
  } catch (err) {
    logger.error('Notification creation failed', { error: err.message, count: rows.length });
    return 0;
  }
}

/**
 * Wrap an event notifier so a failure is logged and never propagates into the
 * underlying workflow (mirrors writeAuditLog semantics, stage-16 §21).
 */
function safeNotifier(fn) {
  return async (...args) => {
    try {
      await fn(...args);
    } catch (err) {
      logger.error('Notification notifier failed', { notifier: fn.name, error: err.message });
    }
  };
}

// ============================================================
// RECIPIENT RESOLUTION (server-side, from DB relationships only)
// ============================================================

function fullName(user) {
  if (!user) return 'a student';
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ').trim();
  return name || 'Student';
}

async function listCoordinatorUserIds() {
  const prisma = getPrisma();
  const rows = await prisma.user.findMany({
    where: { isActive: true, roleAssignments: { some: { role: { role: 'COORDINATOR' } } } },
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

async function userHasRole(userId, role) {
  const prisma = getPrisma();
  if (!userId) return false;
  const found = await prisma.user.findFirst({
    where: { id: userId, roleAssignments: { some: { role: { role } } } },
    select: { id: true },
  });
  return !!found;
}

async function listHodUserIdsByDepartment(departmentId) {
  const prisma = getPrisma();
  const rows = await prisma.hodProfile.findMany({
    where: { departmentId, isActive: true, user: { isActive: true } },
    select: { user: { select: { id: true } } },
  });
  return rows.map((r) => r.user.id);
}

async function listCompanySupervisorUserIds(organizationId) {
  const prisma = getPrisma();
  const rows = await prisma.companySupervisorProfile.findMany({
    where: { organizationId, isActive: true, user: { isActive: true } },
    select: { user: { select: { id: true } } },
  });
  return rows.map((r) => r.user.id);
}

async function listApprovedAcademicSupervisorUserIds(placementId) {
  const prisma = getPrisma();
  const rows = await prisma.supervisorAssignment.findMany({
    where: { placementId, status: 'APPROVED' },
    select: { academicSupervisor: { select: { user: { select: { id: true } } } } },
  });
  return rows.map((r) => r.academicSupervisor.user.id);
}

// ============================================================
// CONTEXT LOADERS
// ============================================================

async function loadPlacementWithNames(placementId) {
  const prisma = getPrisma();
  return prisma.placement.findUnique({
    where: { id: placementId },
    select: {
      id: true,
      status: true,
      organizationId: true,
      organization: { select: { id: true, name: true } },
      student: {
        select: {
          id: true,
          user: { select: { id: true, firstName: true, lastName: true } },
        },
      },
    },
  });
}

async function loadRequestContext(requestId) {
  const prisma = getPrisma();
  return prisma.placementRequest.findUnique({
    where: { id: requestId },
    select: {
      id: true,
      status: true,
      rejectionReason: true,
      organization: { select: { name: true } },
      student: {
        select: { id: true, user: { select: { id: true, firstName: true, lastName: true } } },
      },
    },
  });
}

// ============================================================
// EVENT NOTIFIERS (called by workflow services, post-commit)
// ============================================================

// ── Placement request lifecycle ──────────────────────────────

export const notifyPlacementRequestSubmitted = safeNotifier(async (requestId) => {
  const request = await loadRequestContext(requestId);
  if (!request) return;
  const coordinators = await listCoordinatorUserIds();
  if (coordinators.length === 0) return;
  const studentName = fullName(request.student?.user);
  await createNotifications(
    coordinators.map((userId) => ({
      userId,
      type: NotificationType.PLACEMENT_REQUEST_SUBMITTED,
      title: 'New placement request',
      message: `A placement request has been submitted by ${studentName} and is awaiting review.`,
    }))
  );
});

export const notifyPlacementRequestApproved = safeNotifier(async (requestId) => {
  const request = await loadRequestContext(requestId);
  if (!request) return;
  const studentUserId = request.student?.user?.id;
  if (!studentUserId) return;
  await createNotifications([
    {
      userId: studentUserId,
      type: NotificationType.PLACEMENT_REQUEST_APPROVED,
      title: 'Placement request approved',
      message: `Your placement request${request.organization?.name ? ` at ${request.organization.name}` : ''} has been approved.`,
    },
  ]);
});

export const notifyPlacementRequestRejected = safeNotifier(async (requestId, rejectionReason) => {
  const request = await loadRequestContext(requestId);
  if (!request) return;
  const studentUserId = request.student?.user?.id;
  if (!studentUserId) return;
  const reason = rejectionReason || request.rejectionReason || 'No reason provided';
  await createNotifications([
    {
      userId: studentUserId,
      type: NotificationType.PLACEMENT_REQUEST_REJECTED,
      title: 'Placement request rejected',
      message: `Your placement request${request.organization?.name ? ` at ${request.organization.name}` : ''} has been rejected. Reason: ${reason}`,
    },
  ]);
});

// ── Support letter ───────────────────────────────────────────

export const notifySupportLetterGenerated = safeNotifier(async (placement, letterNumber) => {
  const studentUserId = placement?.student?.user?.id;
  if (!studentUserId) return;
  await createNotifications([
    {
      userId: studentUserId,
      type: NotificationType.SUPPORT_LETTER_GENERATED,
      title: 'Support letter generated',
      message: `Your support letter${letterNumber ? ` (${letterNumber})` : ''} has been generated. You can now submit your company acceptance document.`,
    },
  ]);
});

// ── Company acceptance & placement activation ────────────────

function acceptanceSubmittedMessage(placement) {
  const studentName = fullName(placement?.student?.user);
  const orgName = placement?.organization?.name;
  return `An acceptance document was submitted for ${studentName}${orgName ? ` at ${orgName}` : ''} and is awaiting review.`;
}

export const notifyAcceptanceSubmitted = safeNotifier(async (placement) => {
  const coordinators = await listCoordinatorUserIds();
  if (coordinators.length === 0) return;
  await createNotifications(
    coordinators.map((userId) => ({
      userId,
      type: NotificationType.ACCEPTANCE_SUBMITTED,
      title: 'Acceptance submitted',
      message: acceptanceSubmittedMessage(placement),
    }))
  );
});

export const notifyAcceptanceVerified = safeNotifier(async (placement) => {
  const studentUserId = placement?.student?.user?.id;
  if (!studentUserId) return;
  await createNotifications([
    {
      userId: studentUserId,
      type: NotificationType.ACCEPTANCE_VERIFIED,
      title: 'Acceptance verified',
      message: 'Your company acceptance document has been verified. Your placement can now be activated.',
    },
  ]);
});

export const notifyAcceptanceRejected = safeNotifier(async (placement, rejectionReason) => {
  const studentUserId = placement?.student?.user?.id;
  if (!studentUserId) return;
  const reason = rejectionReason || 'No reason provided';
  await createNotifications([
    {
      userId: studentUserId,
      type: NotificationType.ACCEPTANCE_REJECTED,
      title: 'Acceptance rejected',
      message: `Your acceptance document was rejected. Reason: ${reason}`,
    },
  ]);
});

export const notifyPlacementActivated = safeNotifier(async (placement) => {
  const notifications = [];
  const studentUserId = placement?.student?.user?.id;
  const studentName = fullName(placement?.student?.user);
  const orgName = placement?.organization?.name;

  if (studentUserId) {
    notifications.push({
      userId: studentUserId,
      type: NotificationType.PLACEMENT_ACTIVATED,
      title: 'Placement activated',
      message: `Your placement${orgName ? ` at ${orgName}` : ''} has been activated. You can now submit your internship progress reports.`,
    });
  }

  const supervisorUserIds = await listApprovedAcademicSupervisorUserIds(placement.id);
  for (const userId of supervisorUserIds) {
    notifications.push({
      userId,
      type: NotificationType.PLACEMENT_ACTIVATED,
      title: 'Placement activated',
      message: `Placement for ${studentName} has been activated.`,
    });
  }

  const companySupervisorUserIds = await listCompanySupervisorUserIds(placement.organizationId);
  for (const userId of companySupervisorUserIds) {
    notifications.push({
      userId,
      type: NotificationType.PLACEMENT_ACTIVATED,
      title: 'Placement activated',
      message: `Placement for ${studentName} has been activated.`,
    });
  }

  await createNotifications(notifications);
});

// ── Academic supervisor assignments ──────────────────────────

function assignmentStudentName(assignment) {
  return fullName(assignment?.placement?.student?.user);
}

function assignmentSupervisorName(assignment) {
  return fullName(assignment?.academicSupervisor?.user);
}

export const notifySupervisorAssignmentProposed = safeNotifier(async (assignment) => {
  const departmentId = assignment?.placement?.department?.id;
  if (!departmentId) return;
  // Counterparty routing: the reviewer is never the proposer.
  //   - proposed by a COORDINATOR -> the HOD(s) of the placement's department
  //   - proposed by a HOD         -> the coordinator(s), institution-wide
  const proposerUserId = assignment?.assignedByUserId ?? assignment?.assignedBy?.id;
  const proposedByCoordinator = proposerUserId
    ? await userHasRole(proposerUserId, 'COORDINATOR')
    : false;
  const recipientIds = proposedByCoordinator
    ? await listHodUserIdsByDepartment(departmentId)
    : await listCoordinatorUserIds();
  if (recipientIds.length === 0) return;
  const studentName = assignmentStudentName(assignment);
  const supervisorName = assignmentSupervisorName(assignment);
  await createNotifications(
    recipientIds.map((userId) => ({
      userId,
      type: NotificationType.SUPERVISOR_ASSIGNMENT_PROPOSED,
      title: 'Supervisor proposal pending review',
      message: `A proposal to assign ${supervisorName} as academic supervisor for ${studentName} is awaiting your review.`,
    }))
  );
});

export const notifySupervisorAssignmentApproved = safeNotifier(async (assignment) => {
  const notifications = [];
  const studentUserId = assignment?.placement?.student?.user?.id;
  const supervisorUserId = assignment?.academicSupervisor?.user?.id;
  const studentName = assignmentStudentName(assignment);
  const supervisorName = assignmentSupervisorName(assignment);

  if (studentUserId) {
    notifications.push({
      userId: studentUserId,
      type: NotificationType.SUPERVISOR_ASSIGNMENT_APPROVED,
      title: 'Academic supervisor assigned',
      message: `An academic supervisor (${supervisorName}) has been assigned to your placement.`,
    });
  }
  if (supervisorUserId) {
    notifications.push({
      userId: supervisorUserId,
      type: NotificationType.SUPERVISOR_ASSIGNMENT_APPROVED,
      title: 'Supervisor assignment approved',
      message: `You have been assigned as the academic supervisor for ${studentName}.`,
    });
  }
  await createNotifications(notifications);
});

export const notifySupervisorAssignmentRejected = safeNotifier(async (assignment, reason) => {
  const proposerUserId = assignment?.assignedBy?.id;
  if (!proposerUserId) return;
  const studentName = assignmentStudentName(assignment);
  const supervisorName = assignmentSupervisorName(assignment);
  await createNotifications([
    {
      userId: proposerUserId,
      type: NotificationType.SUPERVISOR_ASSIGNMENT_REJECTED,
      title: 'Supervisor proposal rejected',
      message: `Your proposal to assign ${supervisorName} as academic supervisor for ${studentName} was rejected. Reason: ${reason || 'No reason provided'}`,
    },
  ]);
});

/**
 * Adjustment notice.
 *
 * An adjustment does NOT change the assignment in force: the counterparty
 * rejects the original proposal and signs off on a replacement that starts
 * PROPOSED. Student/supervisor notifications therefore belong to
 * `notifySupervisorAssignmentApproved`, not here. This only alerts the
 * counterparty reviewer that a revised proposal is waiting for them.
 */
export const notifySupervisorAssignmentAdjusted = safeNotifier(async (replacement) => {
  const departmentId = replacement?.placement?.department?.id;
  if (!departmentId) return;
  const proposerUserId = replacement?.assignedByUserId ?? replacement?.assignedBy?.id;
  const proposedByCoordinator = proposerUserId
    ? await userHasRole(proposerUserId, 'COORDINATOR')
    : false;
  const recipientIds = proposedByCoordinator
    ? await listHodUserIdsByDepartment(departmentId)
    : await listCoordinatorUserIds();
  if (recipientIds.length === 0) return;
  const studentName = assignmentStudentName(replacement);
  const supervisorName = assignmentSupervisorName(replacement);
  await createNotifications(
    recipientIds.map((userId) => ({
      userId,
      type: NotificationType.SUPERVISOR_ASSIGNMENT_ADJUSTED,
      title: 'Revised supervisor proposal pending review',
      message: `A proposal to assign ${supervisorName} as academic supervisor for ${studentName} replaces an earlier proposal and is awaiting your review.`,
    }))
  );
});

// ── Weekly reports ───────────────────────────────────────────

export const notifyWeeklyReportSubmitted = safeNotifier(async (placementId, weekNumber) => {
  const placement = await loadPlacementWithNames(placementId);
  if (!placement) return;
  const supervisorUserIds = await listCompanySupervisorUserIds(placement.organizationId);
  if (supervisorUserIds.length === 0) return;
  const studentName = fullName(placement.student?.user);
  await createNotifications(
    supervisorUserIds.map((userId) => ({
      userId,
      type: NotificationType.WEEKLY_REPORT_SUBMITTED,
      title: 'Weekly report submitted',
      message: `Weekly report (Week ${weekNumber}) was submitted by ${studentName} and is awaiting your review.`,
    }))
  );
});

export const notifyWeeklyReportReturned = safeNotifier(async (placementId, weekNumber, reason) => {
  const placement = await loadPlacementWithNames(placementId);
  if (!placement) return;
  const studentUserId = placement.student?.user?.id;
  if (!studentUserId) return;
  await createNotifications([
    {
      userId: studentUserId,
      type: NotificationType.WEEKLY_REPORT_RETURNED,
      title: 'Weekly report returned',
      message: `Your weekly report (Week ${weekNumber}) was returned for revision. Reason: ${reason || 'No reason provided'}`,
    },
  ]);
});

export const notifyWeeklyReportApproved = safeNotifier(async (placementId, weekNumber) => {
  const placement = await loadPlacementWithNames(placementId);
  if (!placement) return;
  const studentUserId = placement.student?.user?.id;
  if (!studentUserId) return;
  await createNotifications([
    {
      userId: studentUserId,
      type: NotificationType.WEEKLY_REPORT_APPROVED,
      title: 'Weekly report approved',
      message: `Your weekly report (Week ${weekNumber}) has been approved.`,
    },
  ]);
});

// ── Evaluations ──────────────────────────────────────────────

function evaluationTypeLabel(type) {
  return type === 'COMPANY' ? 'Company' : type === 'ACADEMIC' ? 'Academic' : type;
}

export const notifyEvaluationSubmitted = safeNotifier(async (evaluationId) => {
  const prisma = getPrisma();
  const evaluation = await prisma.evaluations.findUnique({
    where: { id: evaluationId },
    select: {
      id: true,
      evaluationType: true,
      evaluator: { select: { firstName: true, lastName: true } },
      placement: {
        select: {
          student: { select: { user: { select: { firstName: true, lastName: true } } } },
        },
      },
    },
  });
  if (!evaluation) return;
  const coordinators = await listCoordinatorUserIds();
  if (coordinators.length === 0) return;
  const typeLabel = evaluationTypeLabel(evaluation.evaluationType);
  const studentName = fullName(evaluation.placement?.student?.user);
  const evaluatorName = fullName(evaluation.evaluator);
  await createNotifications(
    coordinators.map((userId) => ({
      userId,
      type: NotificationType.EVALUATION_SUBMITTED,
      title: `${typeLabel} evaluation submitted`,
      message: `A ${typeLabel.toLowerCase()} evaluation for ${studentName} was submitted by ${evaluatorName} and is awaiting review.`,
    }))
  );
});

export const notifyEvaluationPublished = safeNotifier(async (evaluationId) => {
  const prisma = getPrisma();
  const evaluation = await prisma.evaluations.findUnique({
    where: { id: evaluationId },
    select: {
      evaluationType: true,
      placement: {
        select: { student: { select: { user: { select: { id: true } } } } },
      },
    },
  });
  if (!evaluation) return;
  const studentUserId = evaluation.placement?.student?.user?.id;
  if (!studentUserId) return;
  const typeLabel = evaluationTypeLabel(evaluation.evaluationType).toLowerCase();
  await createNotifications([
    {
      userId: studentUserId,
      type: NotificationType.EVALUATION_PUBLISHED,
      title: 'Evaluation published',
      message: `Your ${typeLabel} evaluation has been published.`,
    },
  ]);
});

// ── Defense sessions ─────────────────────────────────────────

function formatDefenseDate(dateValue) {
  if (!dateValue) return 'a scheduled date';
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return String(dateValue);
  return d.toISOString().split('T')[0];
}

function defenseLocation(session) {
  return session.location ? ` at ${session.location}` : '';
}

function panelMemberUserIds(session) {
  return (session.panelMembers || []).map((m) => m.user?.id).filter(Boolean);
}

async function scoredStudentUserIds(sessionId) {
  const prisma = getPrisma();
  const rows = await prisma.defenseScore.findMany({
    where: { defenseSessionId: sessionId },
    select: {
      placement: { select: { student: { select: { user: { select: { id: true } } } } } },
    },
  });
  return rows.map((r) => r.placement.student.user?.id).filter(Boolean);
}

export const notifyDefenseScheduled = safeNotifier(async (session) => {
  const hodUserIds = await listHodUserIdsByDepartment(session.departmentId);
  if (hodUserIds.length === 0) return;
  const dateText = formatDefenseDate(session.defenseDate);
  await createNotifications(
    hodUserIds.map((userId) => ({
      userId,
      type: NotificationType.DEFENSE_SCHEDULED,
      title: 'Defense session scheduled',
      message: `A defense session has been scheduled for ${dateText}${defenseLocation(session)}.`,
    }))
  );
});

export const notifyDefenseUpdated = safeNotifier(async (session) => {
  const memberUserIds = panelMemberUserIds(session);
  if (memberUserIds.length === 0) return;
  const dateText = formatDefenseDate(session.defenseDate);
  await createNotifications(
    memberUserIds.map((userId) => ({
      userId,
      type: NotificationType.DEFENSE_UPDATED,
      title: 'Defense session updated',
      message: `Defense session details were updated. The session is now scheduled for ${dateText}${defenseLocation(session)}.`,
    }))
  );
});

export const notifyDefenseCompleted = safeNotifier(async (session) => {
  const studentUserIds = await scoredStudentUserIds(session.id);
  if (studentUserIds.length === 0) return;
  await createNotifications(
    studentUserIds.map((userId) => ({
      userId,
      type: NotificationType.DEFENSE_COMPLETED,
      title: 'Defense completed',
      message: 'Your defense session has been completed.',
    }))
  );
});

export const notifyDefenseCancelled = safeNotifier(async (session) => {
  const dateText = formatDefenseDate(session.defenseDate);
  const message = `The defense session scheduled for ${dateText} has been cancelled.`;
  const notifications = [];
  for (const userId of panelMemberUserIds(session)) {
    notifications.push({ userId, type: NotificationType.DEFENSE_CANCELLED, title: 'Defense cancelled', message });
  }
  for (const userId of await scoredStudentUserIds(session.id)) {
    notifications.push({ userId, type: NotificationType.DEFENSE_CANCELLED, title: 'Defense cancelled', message });
  }
  await createNotifications(notifications);
});

export const notifyDefensePanelMemberAdded = safeNotifier(async (session, memberUser) => {
  const userId = memberUser?.id;
  if (!userId) return;
  await createNotifications([
    {
      userId,
      type: NotificationType.DEFENSE_PANEL_MEMBER_ADDED,
      title: 'Added to defense panel',
      message: `You have been added as a panel member for a defense session scheduled on ${formatDefenseDate(session.defenseDate)}.`,
    },
  ]);
});

// ── Final results ────────────────────────────────────────────

export const notifyFinalResultCalculated = safeNotifier(async (placementId) => {
  const placement = await loadPlacementWithNames(placementId);
  if (!placement) return;
  const studentUserId = placement.student?.user?.id;
  if (!studentUserId) return;
  await createNotifications([
    {
      userId: studentUserId,
      type: NotificationType.FINAL_RESULT_CALCULATED,
      title: 'Final result calculated',
      message: 'Your final internship result has been calculated.',
    },
  ]);
});

// ============================================================
// USER-FACING OPERATIONS (own-scoped; ownership from token only)
// ============================================================

const NOTIFICATION_SELECT = {
  id: true,
  userId: true,
  type: true,
  title: true,
  message: true,
  isRead: true,
  readAt: true,
  createdAt: true,
};

export async function listNotifications(user, query) {
  const prisma = getPrisma();
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;

  const where = { userId: user.id };
  if (query.isRead !== undefined) where.isRead = query.isRead === 'true';
  if (query.type !== undefined && query.type !== '') where.type = query.type;

  const [total, items] = await Promise.all([
    prisma.notification.count({ where }),
    prisma.notification.findMany({
      where,
      select: NOTIFICATION_SELECT,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items, meta: getPaginationMeta(total, page, limit) };
}

export async function getNotification(id, user) {
  const prisma = getPrisma();
  const notification = await prisma.notification.findFirst({
    where: { id, userId: user.id },
    select: NOTIFICATION_SELECT,
  });
  if (!notification) {
    throw new AppError('Notification not found', { status: 404, code: 'NOT_FOUND' });
  }
  return notification;
}

export async function markAsRead(id, user, req) {
  const prisma = getPrisma();
  const notification = await prisma.notification.findFirst({
    where: { id, userId: user.id },
    select: NOTIFICATION_SELECT,
  });
  if (!notification) {
    throw new AppError('Notification not found', { status: 404, code: 'NOT_FOUND' });
  }

  // Idempotent: marking an already-read notification is a no-op that returns
  // the notification unchanged (stage-16 §11).
  if (notification.isRead) return notification;

  const updated = await prisma.notification.update({
    where: { id },
    data: { isRead: true, readAt: new Date() },
    select: NOTIFICATION_SELECT,
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.NOTIFICATION_READ,
    entityType: 'Notification',
    entityId: id,
    oldValue: { isRead: false },
    newValue: { isRead: true },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return updated;
}

export async function markAllAsRead(user, req) {
  const prisma = getPrisma();
  const result = await prisma.notification.updateMany({
    where: { userId: user.id, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });

  await writeAuditLog({
    userId: user.id,
    action: AuditAction.NOTIFICATION_READ_ALL,
    entityType: 'Notification',
    newValue: { count: result.count },
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });

  return { updated: result.count };
}

export default {
  NotificationType,
  createNotifications,
  listNotifications,
  getNotification,
  markAsRead,
  markAllAsRead,
  notifyPlacementRequestSubmitted,
  notifyPlacementRequestApproved,
  notifyPlacementRequestRejected,
  notifySupportLetterGenerated,
  notifyAcceptanceSubmitted,
  notifyAcceptanceVerified,
  notifyAcceptanceRejected,
  notifyPlacementActivated,
  notifySupervisorAssignmentProposed,
  notifySupervisorAssignmentApproved,
  notifySupervisorAssignmentRejected,
  notifySupervisorAssignmentAdjusted,
  notifyWeeklyReportSubmitted,
  notifyWeeklyReportReturned,
  notifyWeeklyReportApproved,
  notifyEvaluationSubmitted,
  notifyEvaluationPublished,
  notifyDefenseScheduled,
  notifyDefenseUpdated,
  notifyDefenseCompleted,
  notifyDefenseCancelled,
  notifyDefensePanelMemberAdded,
  notifyFinalResultCalculated,
};

// ─── Phase F: Progress Report notifications ───────────────────────────────────

export async function notifyProgressReportSubmitted(report) {
  try {
    const prisma = getPrisma();
    // Notify all approved academic supervisors for this placement
    const assignments = await prisma.supervisorAssignment.findMany({
      where: { placementId: report.placementId, status: 'APPROVED' },
      select: { academicSupervisor: { select: { user: { select: { id: true } } } } },
    });
    const recipientIds = assignments.map((a) => a.academicSupervisor?.user?.id).filter(Boolean);
    if (recipientIds.length === 0) return;
    await createNotifications(
      recipientIds.map((userId) => ({
        userId,
        type: 'PROGRESS_REPORT_SUBMITTED',
        title: 'Monthly/Milestone Report Submitted',
        message: `A progress report has been submitted for placement and is awaiting your review.`,
      }))
    );
  } catch { /* non-blocking */ }
}

export async function notifyProgressReportApproved(report) {
  try {
    const prisma = getPrisma();
    const placement = await prisma.placement.findUnique({
      where: { id: report.placementId },
      select: { student: { select: { userId: true } } },
    });
    if (placement?.student?.userId) {
      await createNotifications([{
        userId: placement.student.userId,
        type: 'PROGRESS_REPORT_APPROVED',
        title: 'Progress Report Approved',
        message: 'Your progress report has been approved.',
      }]);
    }
  } catch { /* non-blocking */ }
}

export async function notifyProgressReportReturned(report) {
  try {
    const prisma = getPrisma();
    const placement = await prisma.placement.findUnique({
      where: { id: report.placementId },
      select: { student: { select: { userId: true } } },
    });
    if (placement?.student?.userId) {
      await createNotifications([{
        userId: placement.student.userId,
        type: 'PROGRESS_REPORT_RETURNED',
        title: 'Progress Report Returned',
        message: `Your progress report has been returned for revision.${report.rejectionReason ? ' Reason: ' + report.rejectionReason : ''}`,
      }]);
    }
  } catch { /* non-blocking */ }
}
