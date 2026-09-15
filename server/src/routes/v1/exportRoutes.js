import { Router } from 'express';
import { exportScope } from '../../controllers/exportController.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';

/**
 * /api/v1/exports
 *
 * GET /exports/students        COORDINATOR / HOD
 * GET /exports/placements      COORDINATOR / HOD
 * GET /exports/final-results   COORDINATOR / HOD
 *
 * HOD scope is always the caller's own department (server-enforced).
 * OPTIONAL GET exportsPersist: query param departmentId is accepted, but for
 * HOD callers it is ignored (see resolvePlacementWhere).
 */
const router = Router();

const EXPORT_SCOPES = ['students', 'placements', 'final-results'];

function exportHandler(scope) {
  return (req, res, next) => {
    req.params = { ...req.params, scope };
    return exportScope(req, res, next);
  };
}

for (const scope of EXPORT_SCOPES) {
  router.get(`/${scope}`, authenticateRequest, requireRole('COORDINATOR', 'HOD'), exportHandler(scope));
}

export default router;