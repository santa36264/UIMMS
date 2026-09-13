import { Router } from 'express';
import * as ctrl from '../../controllers/finalResultController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import {
  finalResultIdParamsSchema,
  placementParamsSchema,
  listFinalResultsQuerySchema,
  emptyBodySchema,
} from '../../validators/finalResultValidators.js';

/**
 * Stage 15 — Final Results routes
 *
 * /api/v1/final-results
 *   GET  /            AUTHENTICATED         list (role-scoped)
 *   GET  /config      COORDINATOR, HOD      active grade configuration
 *   GET  /:id         AUTHENTICATED         get one (role-scoped)
 *
 * /api/v1/placements/:id/final-result
 *   GET  /            AUTHENTICATED         get by placement (role-scoped)
 *   POST /calculate   COORDINATOR, HOD      calculate/recalculate (unapproved only)
 *
 * No approval/rejection endpoints are exposed: final-result approval authority
 * is UNRESOLVED (doc/stage-15.txt §12 STOP condition).
 */
export const finalResultRouter = Router();
finalResultRouter.use(authenticateRequest);

finalResultRouter.get(
  '/',
  validate(listFinalResultsQuerySchema, 'query'),
  ctrl.list
);

finalResultRouter.get(
  '/config',
  requireRole('COORDINATOR', 'HOD'),
  ctrl.config
);

finalResultRouter.get(
  '/:id',
  validate(finalResultIdParamsSchema, 'params'),
  ctrl.getById
);

export const placementFinalResultRouter = Router({ mergeParams: true });
placementFinalResultRouter.use(authenticateRequest);

placementFinalResultRouter.get(
  '/',
  validate(placementParamsSchema, 'params'),
  ctrl.getByPlacement
);

placementFinalResultRouter.post(
  '/calculate',
  requireRole('COORDINATOR', 'HOD'),
  validate(placementParamsSchema, 'params'),
  validate(emptyBodySchema),
  ctrl.calculate
);

export default { finalResultRouter, placementFinalResultRouter };