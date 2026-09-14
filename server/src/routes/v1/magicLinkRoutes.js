import { Router } from 'express';
import * as magicLinkController from '../../controllers/magicLinkController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { placementIdParamsSchema } from '../../validators/magicLinkValidators.js';

/**
 * Evaluation-token generation routes (Master Fixation).
 *
 * POST /placements/:id/evaluation-tokens — COORDINATOR / HOD (department-scoped
 * via resolvePlacementAccess). Returns the raw token exactly once; the DB
 * stores only its SHA-256 hash (ADR-SEC-07).
 */

const magicLinkRoutes = Router();
magicLinkRoutes.use(authenticateRequest);

magicLinkRoutes.post(
  '/:id/evaluation-tokens',
  validate(placementIdParamsSchema, 'params'),
  magicLinkController.generate
);

export default magicLinkRoutes;