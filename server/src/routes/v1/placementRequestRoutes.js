import { Router } from 'express';
import * as placementRequestController from '../../controllers/placementRequestController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import {
  placementRequestIdParamsSchema,
  createPlacementRequestSchema,
  updatePlacementRequestSchema,
  listPlacementRequestsQuerySchema,
  submitPlacementRequestSchema,
  startReviewPlacementRequestSchema,
  approvePlacementRequestSchema,
  cancelPlacementRequestSchema,
  rejectPlacementRequestSchema,
} from '../../validators/placementRequestValidators.js';

/**
 * /api/v1/placement-requests
 *
 *   POST  /placement-requests             STUDENT (own)      create (DRAFT)
 *   GET   /placement-requests             STUDENT (own) / COORDINATOR, HOD (all)
 *   GET   /placement-requests/:id         STUDENT (own) / COORDINATOR, HOD
 *   PATCH /placement-requests/:id         STUDENT (own, DRAFT/SUBMITTED) edit fields
 *   POST  /placement-requests/:id/submit  STUDENT (own)      DRAFT -> SUBMITTED
 *   POST  /placement-requests/:id/cancel  STUDENT (own) or COORDINATOR, HOD
 *   POST  /placement-requests/:id/start-review COORDINATOR, HOD SUBMITTED -> UNDER_REVIEW
 *   POST  /placement-requests/:id/approve COORDINATOR, HOD  UNDER_REVIEW -> APPROVED
 *   POST  /placement-requests/:id/reject  COORDINATOR, HOD  UNDER_REVIEW -> REJECTED
 *
 * Review/approve/reject are explicit action endpoints (per Module 5) — clients
 * never pick a final status through a generic PATCH body.
 */
const router = Router();

router.use(authenticateRequest);

router.post(
  '/',
  requireRole('STUDENT'),
  validate(createPlacementRequestSchema),
  placementRequestController.create
);

router.get(
  '/',
  validate(listPlacementRequestsQuerySchema, 'query'),
  placementRequestController.list
);

router.get(
  '/:id',
  validate(placementRequestIdParamsSchema, 'params'),
  placementRequestController.get
);

router.patch(
  '/:id',
  requireRole('STUDENT'),
  validate(placementRequestIdParamsSchema, 'params'),
  validate(updatePlacementRequestSchema),
  placementRequestController.edit
);

router.post(
  '/:id/submit',
  requireRole('STUDENT'),
  validate(placementRequestIdParamsSchema, 'params'),
  validate(submitPlacementRequestSchema),
  placementRequestController.submit
);

router.post(
  '/:id/cancel',
  validate(placementRequestIdParamsSchema, 'params'),
  validate(cancelPlacementRequestSchema),
  placementRequestController.cancel
);

router.post(
  '/:id/start-review',
  requireRole('COORDINATOR', 'HOD'),
  validate(placementRequestIdParamsSchema, 'params'),
  validate(startReviewPlacementRequestSchema),
  placementRequestController.startReview
);

router.post(
  '/:id/approve',
  requireRole('COORDINATOR', 'HOD'),
  validate(placementRequestIdParamsSchema, 'params'),
  validate(approvePlacementRequestSchema),
  placementRequestController.approve
);

router.post(
  '/:id/reject',
  requireRole('COORDINATOR', 'HOD'),
  validate(placementRequestIdParamsSchema, 'params'),
  validate(rejectPlacementRequestSchema),
  placementRequestController.reject
);

export default router;