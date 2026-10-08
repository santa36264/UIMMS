import getPrisma from '../config/db.js';
import logger from '../utils/logger.js';

/**
 * Append-only audit log service.
 *
 * Every significant security/business event creates an AuditLog record.
 * Audit logs are immutable once created; ordinary users cannot modify them.
 *
 * Never log: passwords, tokens, secrets, or unnecessary sensitive information.
 */

export async function writeAuditLog({
  userId = null,
  action,
  entityType,
  entityId = null,
  oldValue = null,
  newValue = null,
  ipAddress = null,
  userAgent = null,
}) {
  try {
    const prisma = getPrisma();
    await prisma.auditLog.create({
      data: {
        userId,
        action,
        entityType,
        entityId: entityId ? String(entityId) : null,
        oldValue: oldValue || undefined,
        newValue: newValue || undefined,
        ipAddress: ipAddress || undefined,
        userAgent: userAgent ? String(userAgent).substring(0, 500) : undefined,
      },
    });
  } catch (err) {
    logger.error('Audit log write failed', { action, entityType, entityId, error: err.message });
  }
}

// ============================================================
// SECURITY EVENT CONVENIENCE WRAPPERS
// ============================================================

export const AuditAction = {
  LOGIN_SUCCESS: 'LOGIN_SUCCESS',
  LOGIN_FAILURE: 'LOGIN_FAILURE',
  LOGOUT: 'LOGOUT',
  REFRESH_SUCCESS: 'REFRESH_SUCCESS',
  REFRESH_FAILURE: 'REFRESH_FAILURE',
  PASSWORD_CHANGE: 'PASSWORD_CHANGE',
  ROLE_CHANGE: 'ROLE_CHANGE',
  UNAUTHORIZED_ACCESS: 'UNAUTHORIZED_ACCESS',
  TOKEN_REUSE: 'TOKEN_REUSE',
  PLACEMENT_STATUS_CHANGE: 'PLACEMENT_STATUS_CHANGE',
  GRADE_APPROVED: 'GRADE_APPROVED',
  SUPERVISOR_REASSIGNED: 'SUPERVISOR_REASSIGNED',
  DOCUMENT_UPLOADED: 'DOCUMENT_UPLOADED',
  DOCUMENT_ACCESSED: 'DOCUMENT_ACCESSED',
  SUPPORT_LETTER_GENERATED: 'SUPPORT_LETTER_GENERATED',
  ACCOUNT_DEACTIVATED: 'ACCOUNT_DEACTIVATED',
  ORGANIZATION_CREATED: 'ORGANIZATION_CREATED',
  ORGANIZATION_UPDATED: 'ORGANIZATION_UPDATED',
  ORGANIZATION_DEACTIVATED: 'ORGANIZATION_DEACTIVATED',
  CONTACT_ADDED: 'CONTACT_ADDED',
  CONTACT_UPDATED: 'CONTACT_UPDATED',
  CONTACT_DEACTIVATED: 'CONTACT_DEACTIVATED',
  COMPANY_SUPERVISOR_CREATED: 'COMPANY_SUPERVISOR_CREATED',
  COMPANY_SUPERVISOR_UPDATED: 'COMPANY_SUPERVISOR_UPDATED',
  COMPANY_SUPERVISOR_DEACTIVATED: 'COMPANY_SUPERVISOR_DEACTIVATED',
  PLACEMENT_REQUEST_CREATED: 'PLACEMENT_REQUEST_CREATED',
  PLACEMENT_REQUEST_UPDATED: 'PLACEMENT_REQUEST_UPDATED',
  PLACEMENT_REQUEST_SUBMITTED: 'PLACEMENT_REQUEST_SUBMITTED',
  PLACEMENT_REQUEST_CANCELLED: 'PLACEMENT_REQUEST_CANCELLED',
  PLACEMENT_REQUEST_REVIEW_STARTED: 'PLACEMENT_REQUEST_REVIEW_STARTED',
  PLACEMENT_REQUEST_APPROVED: 'PLACEMENT_REQUEST_APPROVED',
  PLACEMENT_REQUEST_REJECTED: 'PLACEMENT_REQUEST_REJECTED',
  ACCEPTANCE_SUBMITTED: 'ACCEPTANCE_SUBMITTED',
  ACCEPTANCE_RESUBMITTED: 'ACCEPTANCE_RESUBMITTED',
  ACCEPTANCE_REVIEWED: 'ACCEPTANCE_REVIEWED',
  ACCEPTANCE_VERIFIED: 'ACCEPTANCE_VERIFIED',
  ACCEPTANCE_REJECTED: 'ACCEPTANCE_REJECTED',
  PLACEMENT_ACTIVATED: 'PLACEMENT_ACTIVATED',
  SUPERVISOR_ASSIGNMENT_PROPOSED: 'SUPERVISOR_ASSIGNMENT_PROPOSED',
  SUPERVISOR_ASSIGNMENT_APPROVED: 'SUPERVISOR_ASSIGNMENT_APPROVED',
  SUPERVISOR_ASSIGNMENT_REJECTED: 'SUPERVISOR_ASSIGNMENT_REJECTED',
  SUPERVISOR_ASSIGNMENT_ADJUSTED: 'SUPERVISOR_ASSIGNMENT_ADJUSTED',
  SUPERVISOR_ASSIGNMENT_REASSIGNED: 'SUPERVISOR_ASSIGNMENT_REASSIGNED',
  SUPERVISOR_ASSIGNMENT_ENDED: 'SUPERVISOR_ASSIGNMENT_ENDED',
  SUPERVISOR_ASSIGNMENT_ACTIVATED: 'SUPERVISOR_ASSIGNMENT_ACTIVATED',
  HOD_PROFILE_CREATED: 'HOD_PROFILE_CREATED',
  HOD_PROFILE_UPDATED: 'HOD_PROFILE_UPDATED',
  HOD_PROFILE_DEACTIVATED: 'HOD_PROFILE_DEACTIVATED',
  // Stage 13 — Evaluation Management
  EVALUATION_CREATED: 'EVALUATION_CREATED',
  EVALUATION_UPDATED: 'EVALUATION_UPDATED',
  EVALUATION_SUBMITTED: 'EVALUATION_SUBMITTED',
  EVALUATION_REVIEWED: 'EVALUATION_REVIEWED',
  EVALUATION_PUBLISHED: 'EVALUATION_PUBLISHED',
  EVALUATION_SCORE_UPDATED: 'EVALUATION_SCORE_UPDATED',
  // Stage 14 — Defense Management & Digital Defense Assessment
  DEFENSE_SESSION_CREATED: 'DEFENSE_SESSION_CREATED',
  DEFENSE_SESSION_UPDATED: 'DEFENSE_SESSION_UPDATED',
  DEFENSE_STARTED: 'DEFENSE_STARTED',
  DEFENSE_COMPLETED: 'DEFENSE_COMPLETED',
  DEFENSE_CANCELLED: 'DEFENSE_CANCELLED',
  DEFENSE_PANEL_MEMBER_ADDED: 'DEFENSE_PANEL_MEMBER_ADDED',
  DEFENSE_PANEL_MEMBER_REMOVED: 'DEFENSE_PANEL_MEMBER_REMOVED',
  DEFENSE_SCORE_CREATED: 'DEFENSE_SCORE_CREATED',
  DEFENSE_SCORE_UPDATED: 'DEFENSE_SCORE_UPDATED',
  // Stage 15 — Final Grade Aggregation & Final Results
  FINAL_RESULT_CALCULATED: 'FINAL_RESULT_CALCULATED',
  FINAL_RESULT_RECALCULATED: 'FINAL_RESULT_RECALCULATED',
  // Stage 12 — Internship Progress Monitoring
  DAILY_ACTIVITY_CREATED: 'DAILY_ACTIVITY_CREATED',
  DAILY_ACTIVITY_UPDATED: 'DAILY_ACTIVITY_UPDATED',
  DAILY_ACTIVITY_DELETED: 'DAILY_ACTIVITY_DELETED',
  WEEKLY_REPORT_CREATED: 'WEEKLY_REPORT_CREATED',
  WEEKLY_REPORT_SUBMITTED: 'WEEKLY_REPORT_SUBMITTED',
  WEEKLY_REPORT_APPROVED: 'WEEKLY_REPORT_APPROVED',
  WEEKLY_REPORT_RETURNED: 'WEEKLY_REPORT_RETURNED',
  WEEKLY_REPORT_RESUBMITTED: 'WEEKLY_REPORT_RESUBMITTED',
  SUPERVISION_VISIT_CREATED: 'SUPERVISION_VISIT_CREATED',
  SUPERVISION_VISIT_UPDATED: 'SUPERVISION_VISIT_UPDATED',
  ATTENDANCE_RECORDED: 'ATTENDANCE_RECORDED',
  ATTENDANCE_UPDATED: 'ATTENDANCE_UPDATED',
  // Stage 16 — Notifications & Communication
  NOTIFICATION_READ: 'NOTIFICATION_READ',
  NOTIFICATION_READ_ALL: 'NOTIFICATION_READ_ALL',
  // Master Fixation — user profile + documents + final reports + catalogs + magic link
  USER_PROFILE_UPDATED: 'USER_PROFILE_UPDATED',
  DOCUMENT_STATUS_CHANGED: 'DOCUMENT_STATUS_CHANGED',
  FINAL_REPORT_SUBMITTED: 'FINAL_REPORT_SUBMITTED',
  FINAL_REPORT_REVIEWED: 'FINAL_REPORT_REVIEWED',
  EVALUATION_TOKEN_CREATED: 'EVALUATION_TOKEN_CREATED',
  EVALUATION_TOKEN_USED: 'EVALUATION_TOKEN_USED',
  // Phase A — Department management
  DEPARTMENT_CREATED: 'DEPARTMENT_CREATED',
  DEPARTMENT_UPDATED: 'DEPARTMENT_UPDATED',
  // Phase 3 — password management, photos and data export
  PASSWORD_RESET_REQUESTED: 'PASSWORD_RESET_REQUESTED',
  PASSWORD_RESET_COMPLETED: 'PASSWORD_RESET_COMPLETED',
  PHOTO_UPDATED: 'PHOTO_UPDATED',
  EXPORT_PERFORMED: 'EXPORT_PERFORMED',
  // Phase 4 — bulk import
  IMPORT_JOB_CREATED: 'IMPORT_JOB_CREATED',
  IMPORT_JOB_COMPLETED: 'IMPORT_JOB_COMPLETED',
  IMPORT_JOB_FAILED: 'IMPORT_JOB_FAILED',
  // Phase E — Internship Configuration
  INTERNSHIP_CONFIG_CREATED: 'INTERNSHIP_CONFIG_CREATED',
  INTERNSHIP_CONFIG_UPDATED: 'INTERNSHIP_CONFIG_UPDATED',
  // Phase F — Progress Reports (monthly/milestone)
  PROGRESS_REPORT_CREATED: 'PROGRESS_REPORT_CREATED',
  PROGRESS_REPORT_UPDATED: 'PROGRESS_REPORT_UPDATED',
  PROGRESS_REPORT_SUBMITTED: 'PROGRESS_REPORT_SUBMITTED',
  PROGRESS_REPORT_APPROVED: 'PROGRESS_REPORT_APPROVED',
  PROGRESS_REPORT_RETURNED: 'PROGRESS_REPORT_RETURNED',
  PROGRESS_REPORT_MENTOR_SIGNED: 'PROGRESS_REPORT_MENTOR_SIGNED',
  // Phase G — University Branding Config
  BRANDING_CONFIG_CREATED: 'BRANDING_CONFIG_CREATED',
  BRANDING_CONFIG_UPDATED: 'BRANDING_CONFIG_UPDATED',
  // Phase I — Clearance Workflow
  CLEARANCE_GRANTED: 'CLEARANCE_GRANTED',
  CLEARANCE_REJECTED: 'CLEARANCE_REJECTED',
  // Task #2 — Document Workflow State Machine
  SUPPORT_LETTER_APPROVED: 'SUPPORT_LETTER_APPROVED',
  SUPPORT_LETTER_SIGNED: 'SUPPORT_LETTER_SIGNED',
  SUPPORT_LETTER_STAMPED: 'SUPPORT_LETTER_STAMPED',
  SUPPORT_LETTER_ISSUED: 'SUPPORT_LETTER_ISSUED',
  SUPPORT_LETTER_REVOKED: 'SUPPORT_LETTER_REVOKED',
};

export async function auditLoginSuccess(userId, req) {
  await writeAuditLog({
    userId,
    action: AuditAction.LOGIN_SUCCESS,
    entityType: 'User',
    entityId: userId,
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });
}

export async function auditLoginFailure(email, req, userId = null) {
  await writeAuditLog({
    userId,
    action: AuditAction.LOGIN_FAILURE,
    entityType: 'User',
    entityId: userId || email,
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });
}

export async function auditLogout(userId, req) {
  await writeAuditLog({
    userId,
    action: AuditAction.LOGOUT,
    entityType: 'User',
    entityId: userId,
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });
}

export async function auditRefreshSuccess(userId, req) {
  await writeAuditLog({
    userId,
    action: AuditAction.REFRESH_SUCCESS,
    entityType: 'User',
    entityId: userId,
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });
}

export async function auditRefreshFailure(req) {
  await writeAuditLog({
    action: AuditAction.REFRESH_FAILURE,
    entityType: 'Token',
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });
}

export async function auditTokenReuse(userId, req, meta) {
  await writeAuditLog({
    userId,
    action: AuditAction.TOKEN_REUSE,
    entityType: 'Token',
    entityId: meta?.familyId,
    newValue: meta || null,
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });
}

export async function auditUnauthorizedAccess(userId, action, entityType, entityId, req) {
  await writeAuditLog({
    userId,
    action: AuditAction.UNAUTHORIZED_ACCESS,
    entityType,
    entityId,
    ipAddress: req?.ip,
    userAgent: req?.headers?.['user-agent'],
  });
}
