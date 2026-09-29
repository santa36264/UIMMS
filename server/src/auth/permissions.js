/**
 * Role-based permission registry.
 *
 * UIMMS authorization is role-based (server-side). This registry maps named
 * permissions to the roles that hold them. It centralizes permission grants so
 * feature stages use `requirePermission(...)` instead of re-declaring role lists.
 *
 * The map below is the MINIMUM baseline aligned with the Stage 05 authorization
 * summary and the Stage 06 role-navigation matrix. It is extended by feature
 * stages as modules land. It is not a security boundary by itself — every
 * resource endpoint still performs ownership/scope checks against the database.
 */

export const Permissions = {
  AUDIT_VIEW: 'audit:view',
  USERS_CHANGE_ROLE: 'users:change-role',
  PLACEMENT_CHANGE_STATUS: 'placement:change-status',
  PLACEMENT_GENERATE_LETTER: 'placement:generate-letter',
  PLACEMENT_CREATE: 'placement:create',
  SUPERVISOR_ASSIGNMENT_PROPOSE: 'supervisor-assignment:propose',
  SUPERVISOR_ASSIGNMENT_REASSIGN: 'supervisor-assignment:reassign',
  SUPERVISOR_ASSIGNMENT_APPROVE: 'supervisor-assignment:approve',
  HOD_PROFILE_MANAGE: 'hod-profile:manage',
  EVALUATION_SUBMIT: 'evaluation:submit',
  // Phase F — daily activity / attendance vertical (centralized authorization).
  DAILY_ACTIVITY_SUBMIT: 'daily-activity:submit',   // STUDENT writes own
  DAILY_ACTIVITY_REVIEW: 'daily-activity:review',   // company+academic supervisors
  ATTENDANCE_RECORD: 'attendance:record',           // coordinator + both supervisors (step 33)
  GRADE_CONFIG_MANAGE: 'grade-configuration:manage',
  DEFENSE_MANAGE: 'defense:manage',
  FINAL_RESULT_CALCULATE: 'final-result:calculate',
  // Phase A (System-fix): Coordinator can create/manage departments.
  // HOD must NOT have this permission.
  DEPARTMENT_MANAGE: 'department:manage',
  // Phase 4 (System-fix): bulk onboarding is COORDINATOR-only.
  IMPORT: 'import:manage',
  // Option A: HOD can create/manage academic supervisors in their own department.
  ACADEMIC_SUPERVISOR_MANAGE: 'academic-supervisor:manage',
};

const ROLE_PERMISSIONS = {
  STUDENT: [
    Permissions.DAILY_ACTIVITY_SUBMIT,
  ],
  COMPANY_SUPERVISOR: [Permissions.EVALUATION_SUBMIT],
  ACADEMIC_SUPERVISOR: [Permissions.EVALUATION_SUBMIT],
  COORDINATOR: [
    Permissions.AUDIT_VIEW,
    Permissions.USERS_CHANGE_ROLE,
    Permissions.PLACEMENT_CHANGE_STATUS,
    Permissions.PLACEMENT_GENERATE_LETTER,
    Permissions.PLACEMENT_CREATE,
    Permissions.SUPERVISOR_ASSIGNMENT_PROPOSE,
    Permissions.SUPERVISOR_ASSIGNMENT_REASSIGN,
    // Reviews proposals raised by a HOD for their own department.
    Permissions.SUPERVISOR_ASSIGNMENT_APPROVE,
    Permissions.HOD_PROFILE_MANAGE,
    Permissions.GRADE_CONFIG_MANAGE,
    Permissions.DEFENSE_MANAGE,
    Permissions.FINAL_RESULT_CALCULATE,
    Permissions.DEPARTMENT_MANAGE,      // Phase A — COORDINATOR only
    Permissions.IMPORT,                  // Phase 4 — COORDINATOR only
    Permissions.ACADEMIC_SUPERVISOR_MANAGE, // Option A — also held by HOD
  ],
  HOD: [
    Permissions.AUDIT_VIEW,
    Permissions.PLACEMENT_CREATE,
    // Proposes academic supervisors for their own department's students; the
    // COORDINATOR signs off so the reviewer is never the proposer.
    Permissions.SUPERVISOR_ASSIGNMENT_PROPOSE,
    // Raises a replacement proposal for an approved assignment in their own
    // department (the COORDINATOR still countersigns it).
    Permissions.SUPERVISOR_ASSIGNMENT_REASSIGN,
    Permissions.SUPERVISOR_ASSIGNMENT_APPROVE,
    Permissions.GRADE_CONFIG_MANAGE,
    Permissions.DEFENSE_MANAGE,
    Permissions.FINAL_RESULT_CALCULATE,
    Permissions.ACADEMIC_SUPERVISOR_MANAGE, // Option A — HOD manages AS in own dept
  ],
};

/**
 * Derive permission codes for an authenticated user from their roles.
 * Roles come from the server-side role assignments (never from the client).
 */
export function getPermissionsForRoles(roles) {
  const perms = new Set();
  for (const role of roles) {
    for (const p of ROLE_PERMISSIONS[role] || []) {
      perms.add(p);
    }
  }
  return [...perms];
}

export default { Permissions, getPermissionsForRoles };