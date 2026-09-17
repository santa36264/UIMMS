import { Router } from 'express';
import * as ctrl from '../../controllers/clearanceController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { z } from 'zod';

const uuid = z.string().uuid();
const placementParams = z.object({ placementId: uuid }).strict();
const typeParams = z.object({ placementId: uuid, type: z.enum(['COMPANY','DEPARTMENT','UNIVERSITY']) }).strict();
const grantBody = z.object({ notes: z.string().trim().max(500).optional() }).strict();
const rejectBody = z.object({ reason: z.string().trim().min(3).max(1000) }).strict();

/**
 * Clearance Workflow routes (Phase I).
 * Nested under /placements/:placementId/clearance
 *
 * GET  /                      role-scoped — get clearance status
 * POST /:type/grant            grant clearance (COMPANY/DEPARTMENT/UNIVERSITY)
 * POST /:type/reject           reject clearance
 */
const router = Router({ mergeParams: true });
router.use(authenticateRequest);

router.get('/', validate(placementParams, 'params'), ctrl.getStatus);
router.post('/:type/grant',  validate(typeParams, 'params'), validate(grantBody),  ctrl.grant);
router.post('/:type/reject', validate(typeParams, 'params'), validate(rejectBody), ctrl.reject);

export default router;
