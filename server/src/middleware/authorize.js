import AppError from '../utils/AppError.js';
import { auditUnauthorizedAccess } from '../services/auditService.js';

/**
 * Authorization middleware (server-side, reusable).
 *
 * Usage chain:
 *   authenticateRequest
 *     -> requireRole(...)
 *     -> requirePermission(...)      (where the permission registry applies)
 *     -> requireResourceAccess(predicate)  (ownership/scope check against DB)
 *     -> controller/service
 *
 * Authority is NEVER taken from req.body (role/userId/organizationId/
 * departmentId). It comes from the authenticated user (req.user) plus server-side
 * data loaded during requireResourceAccess / in the service layer.
 */

function deny(req, next, code, message) {
  auditUnauthorizedAccess(req.user?.id, 'ACCESS_DENIED', 'Route', req.originalUrl, req)
    .catch(() => {});
  return next(new AppError(message, { status: 403, code }));
}

/** Pass only if the authenticated user holds at least one of the given roles. */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const roles = req.user?.roles || [];
    if (!allowedRoles.some((r) => roles.includes(r))) {
      return deny(req, next, 'FORBIDDEN', 'Insufficient permissions');
    }
    return next();
  };
}

/** Pass only if the authenticated user holds the given permission. */
export function requirePermission(permission) {
  return (req, res, next) => {
    const perms = req.user?.permissions || [];
    if (!perms.includes(permission)) {
      return deny(req, next, 'FORBIDDEN', 'Insufficient permissions');
    }
    return next();
  };
}

/**
 * Ownership/scope guard. `check` is an async predicate `(req) => resource|falsy`.
 * A falsy/absent resource is treated as NOT_FOUND (never leaks existence);
 * the caller may pass `{ notFound: 404 }` semantics per the documented policy.
 */
export function requireResourceAccess(check) {
  return async (req, res, next) => {
    try {
      const resource = await check(req);
      if (resource === null || resource === undefined || resource === false) {
        return next(
          new AppError('Resource not found', { status: 404, code: 'NOT_FOUND' })
        );
      }
      req.resource = resource;
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export default { requireRole, requirePermission, requireResourceAccess };