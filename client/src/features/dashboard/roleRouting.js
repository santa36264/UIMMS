/**
 * Role selection for /dashboard only.
 *
 * Presentation rule (not authorization):
 *   1. Honor `activeRole` when it is both present in `user.roles` and a role
 *      with a dashboard composition.
 *   2. Otherwise choose the first supported role in the fixed preference order
 *      COORDINATOR > HOD > ACADEMIC_SUPERVISOR > COMPANY_SUPERVISOR > STUDENT.
 *   3. If the account has no supported dashboard role, return `roles[0]` so the
 *      page can render a clear unsupported-role state.
 *
 * `activeRole` never changes server scope; every dashboard still relies on the
 * backend to derive the caller's data scope from the session.
 */
export const SUPPORTED_ROLE_PREFERENCE = Object.freeze([
  'COORDINATOR',
  'HOD',
  'ACADEMIC_SUPERVISOR',
  'COMPANY_SUPERVISOR',
  'STUDENT',
]);

const SUPPORTED_ROLES = new Set(SUPPORTED_ROLE_PREFERENCE);

export function resolveDashboardRole(user, activeRole) {
  const roles = Array.isArray(user?.roles) ? user.roles : [];

  if (activeRole && roles.includes(activeRole) && SUPPORTED_ROLES.has(activeRole)) {
    return activeRole;
  }

  const preferred = SUPPORTED_ROLE_PREFERENCE.find((role) => roles.includes(role));
  if (preferred) return preferred;

  return roles[0] || null;
}
