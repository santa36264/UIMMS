import { Router } from 'express';
import * as auditLogController from '../../controllers/auditLogController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requirePermission } from '../../middleware/authorize.js';
import { Permissions } from '../../auth/permissions.js';
import {
  listAuditLogsQuerySchema,
  exportAuditLogsQuerySchema,
} from '../../validators/auditLogValidators.js';

/**
 * Audit Log read routes (Master Fixation).
 *
 * Permission: AUDIT_VIEW (COORDINATOR, HOD). HOD is department-scoped in the
 * service. The export endpoint returns CSV with the same scope/filters.
 */

const auditLogRoutes = Router();
auditLogRoutes.use(authenticateRequest);
auditLogRoutes.use(requirePermission(Permissions.AUDIT_VIEW));

auditLogRoutes.get('/', validate(listAuditLogsQuerySchema, 'query'), auditLogController.list);
auditLogRoutes.get('/export', validate(exportAuditLogsQuerySchema, 'query'), auditLogController.exportCsv);

export default auditLogRoutes;