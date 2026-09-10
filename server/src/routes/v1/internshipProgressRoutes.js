import { Router } from 'express';
import * as ctrl from '../../controllers/internshipProgressController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { z } from 'zod';

const placementIdParamsSchema = z.object({ placementId: z.string().uuid('Valid UUID required') }).strict();

/**
 * /api/v1/internship-progress/:placementId
 *
 *   GET  AUTHENTICATED (role-scoped)  — progress summary for a placement
 */
const router = Router();
router.use(authenticateRequest);

router.get(
  '/:placementId',
  validate(placementIdParamsSchema, 'params'),
  ctrl.getProgress
);

export default router;
