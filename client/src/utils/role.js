import { ROLES } from '../config/nav.jsx';

export function hasAnyRole(userRoles, allowed) {
  if (!Array.isArray(userRoles)) return false;
  if (!allowed || allowed.length === 0) return true;
  return allowed.some((r) => userRoles.includes(r));
}

export function isCoordinator(user) {
  return hasAnyRole(user?.roles, [ROLES.COORDINATOR]);
}

export function isHod(user) {
  return hasAnyRole(user?.roles, [ROLES.HOD]);
}

export function isStudent(user) {
  return hasAnyRole(user?.roles, [ROLES.STUDENT]);
}

export function isCompanySupervisor(user) {
  return hasAnyRole(user?.roles, [ROLES.COMPANY_SUPERVISOR]);
}

export function isAcademicSupervisor(user) {
  return hasAnyRole(user?.roles, [ROLES.ACADEMIC_SUPERVISOR]);
}

export function isManager(user) {
  return hasAnyRole(user?.roles, [ROLES.COORDINATOR, ROLES.HOD]);
}