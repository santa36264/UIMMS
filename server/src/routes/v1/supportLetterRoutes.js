import { Router } from 'express';
import * as supportLetterController from '../../controllers/supportLetterController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { z } from 'zod';
import {
  placementIdParamsSchema,
  generateSupportLetterSchema,
} from '../../validators/supportLetterValidators.js';

const letterIdParamsSchema = z.object({ letterId: z.string().uuid() }).strict();
const revokeSchema = z.object({ reason: z.string().trim().min(1).max(500) }).strict();

/**
 * /api/v1/placements/:id/support-letter
 *
 *   POST   /placements/:id/support-letter              COORDINATOR, HOD  generate letter
 *   GET    /placements/:id/support-letter              placement-scoped  retrieve letter metadata
 *   GET    /placements/:id/support-letter/download     placement-scoped  download PDF
 * 
 * /api/v1/support-letters/:letterId/... (Workflow actions - Task #2)
 * 
 *   POST   /support-letters/:letterId/approve         COORDINATOR, HOD  approve letter
 *   POST   /support-letters/:letterId/sign            COORDINATOR       sign letter
 *   POST   /support-letters/:letterId/stamp           COORDINATOR       stamp letter
 *   POST   /support-letters/:letterId/issue           COORDINATOR       issue letter
 *   POST   /support-letters/:letterId/revoke          COORDINATOR       revoke letter
 */
const router = Router({ mergeParams: true });

router.use(authenticateRequest);

router.post(
  '/',
  requireRole('COORDINATOR', 'HOD'),
  validate(placementIdParamsSchema, 'params'),
  validate(generateSupportLetterSchema),
  supportLetterController.generate
);

router.get(
  '/',
  validate(placementIdParamsSchema, 'params'),
  supportLetterController.getByPlacement
);

router.get(
  '/download',
  validate(placementIdParamsSchema, 'params'),
  supportLetterController.downloadPdf
);

// Workflow actions - placed after placement-specific routes to avoid conflicts
// These are exposed at a different base path in index.js
export const workflowRouter = Router();
workflowRouter.use(authenticateRequest);

workflowRouter.post(
  '/:letterId/approve',
  requireRole('COORDINATOR', 'HOD'),
  validate(letterIdParamsSchema, 'params'),
  supportLetterController.approve
);

workflowRouter.post(
  '/:letterId/sign',
  requireRole('COORDINATOR'),
  validate(letterIdParamsSchema, 'params'),
  supportLetterController.sign
);

workflowRouter.post(
  '/:letterId/stamp',
  requireRole('COORDINATOR'),
  validate(letterIdParamsSchema, 'params'),
  supportLetterController.stamp
);

workflowRouter.post(
  '/:letterId/issue',
  requireRole('COORDINATOR'),
  validate(letterIdParamsSchema, 'params'),
  supportLetterController.issue
);

workflowRouter.post(
  '/:letterId/revoke',
  requireRole('COORDINATOR'),
  validate(letterIdParamsSchema, 'params'),
  validate(revokeSchema),
  supportLetterController.revoke
);

export default router;
