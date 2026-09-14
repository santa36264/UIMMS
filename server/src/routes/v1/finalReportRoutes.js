import { Router } from 'express';
import * as finalReportController from '../../controllers/finalReportController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import {
  placementIdParamsSchema,
  finalReportIdParamsSchema,
  submitFinalReportSchema,
  updateFinalReportSchema,
} from '../../validators/finalReportValidators.js';

/**
 * Final Report routes (Master Fixation).
 *
 * GET  /placements/:id/final-report   — placement-scoped read
 * POST /placements/:id/final-report   — STUDENT (own placement) create+submit
 * PATCH /final-reports/:id            — STUDENT (draft edits) / reviewer
 *                                      (COORDINATOR, HOD, ACADEMIC_SUPERVISOR)
 */

const placementFinalReportRouter = Router({ mergeParams: true });
placementFinalReportRouter.use(authenticateRequest);

placementFinalReportRouter.get(
  '/',
  validate(placementIdParamsSchema, 'params'),
  finalReportController.get
);
placementFinalReportRouter.post(
  '/',
  validate(placementIdParamsSchema, 'params'),
  validate(submitFinalReportSchema),
  finalReportController.submit
);

const finalReportRouter = Router();
finalReportRouter.use(authenticateRequest);
finalReportRouter.patch(
  '/:id',
  validate(finalReportIdParamsSchema, 'params'),
  validate(updateFinalReportSchema),
  finalReportController.review
);

export { placementFinalReportRouter, finalReportRouter };