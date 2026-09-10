import { Router } from 'express';
import * as placementController from '../../controllers/placementController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import {
  placementIdParamsSchema,
  listPlacementsQuerySchema,
  createPlacementSchema,
  createPlacementFromRequestSchema,
  updatePlacementSchema,
  transitionPlacementStatusSchema,
} from '../../validators/placementValidators.js';

/**
 * /api/v1/placements
 *
 *   GET    /placements                              AUTHENTICATED (role-scoped)
 *   GET    /placements/:id                          AUTHENTICATED (ownership/scope)
 *   POST   /placements                              COORDINATOR, HOD (create directly)
 *   POST   /placements/from-request                 COORDINATOR (create from approved request)
 *   PATCH  /placements/:id                          COORDINATOR, HOD (non-status update)
 *   POST   /placements/:id/status                   COORDINATOR, HOD (controlled transition)
 *   GET    /placements/:id/status-history           AUTHENTICATED (placement-scoped)
 */
const router = Router();

router.use(authenticateRequest);

router.get(
  '/',
  validate(listPlacementsQuerySchema, 'query'),
  placementController.list
);

router.get(
  '/:id',
  validate(placementIdParamsSchema, 'params'),
  placementController.get
);

router.post(
  '/',
  requireRole('COORDINATOR', 'HOD'),
  validate(createPlacementSchema),
  placementController.create
);

router.post(
  '/from-request',
  requireRole('COORDINATOR', 'HOD'),
  validate(createPlacementFromRequestSchema),
  placementController.createFromRequest
);

router.patch(
  '/:id',
  requireRole('COORDINATOR', 'HOD'),
  validate(placementIdParamsSchema, 'params'),
  validate(updatePlacementSchema),
  placementController.update
);

router.post(
  '/:id/status',
  requireRole('COORDINATOR', 'HOD'),
  validate(placementIdParamsSchema, 'params'),
  validate(transitionPlacementStatusSchema),
  placementController.transitionStatus
);

router.get(
  '/:id/status-history',
  validate(placementIdParamsSchema, 'params'),
  placementController.statusHistory
);

export default router;
