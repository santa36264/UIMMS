import { Router } from 'express';
import * as acceptanceController from '../../controllers/acceptanceController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import {
  placementIdParamsSchema,
  submitAcceptanceSchema,
  resubmitAcceptanceSchema,
  rejectAcceptanceSchema,
  emptyBodySchema,
  listAcceptancesQuerySchema,
} from '../../validators/acceptanceValidators.js';

/**
 * Company Acceptance & Placement Activation (Stage 10) routes.
 *
 * Two routers are exported:
 *   1. `acceptancePlacementRouter`  — nested under /api/v1/placements/:id/acceptance
 *   2. `acceptanceListRouter`       — mounted at /api/v1/placements/acceptance-submissions
 *
 * Student / Company Supervisor:
 *   GET    /placements/:id/acceptance/status       AUTHENTICATED (placement-scoped)
 *   GET    /placements/:id/acceptance              AUTHENTICATED (placement-scoped)
 *   POST   /placements/:id/acceptance              STUDENT, COMPANY_SUPERVISOR (own)
 *   POST   /placements/:id/acceptance/resubmit     STUDENT, COMPANY_SUPERVISOR (after rejection)
 *
 * Coordinator:
 *   GET    /placements/acceptance-submissions      COORDINATOR (list all)
 *   GET    /placements/:id/acceptance/detail       COORDINATOR (full detail)
 *   POST   /placements/:id/acceptance/review       COORDINATOR
 *   POST   /placements/:id/acceptance/verify       COORDINATOR
 *   POST   /placements/:id/acceptance/reject       COORDINATOR
 *   POST   /placements/:id/acceptance/activate     COORDINATOR (only)
 */

// ============================================================
// LIST ROUTER (/placements/acceptance-submissions)
// ============================================================

const acceptanceListRouter = Router();

acceptanceListRouter.use(authenticateRequest);

acceptanceListRouter.get(
  '/',
  requireRole('COORDINATOR'),
  validate(listAcceptancesQuerySchema, 'query'),
  acceptanceController.list
);

// ============================================================
// PLACEMENT ROUTER (/placements/:id/acceptance)
// ============================================================

const acceptancePlacementRouter = Router({ mergeParams: true });

acceptancePlacementRouter.use(authenticateRequest);

// ── Student / Company Supervisor / Coordinator: view acceptance status ──
acceptancePlacementRouter.get(
  '/status',
  validate(placementIdParamsSchema, 'params'),
  acceptanceController.getStatus
);

// ── Coordinator: full detail view ──
acceptancePlacementRouter.get(
  '/detail',
  requireRole('COORDINATOR'),
  validate(placementIdParamsSchema, 'params'),
  acceptanceController.getDetail
);

// ── Student / Company Supervisor / Coordinator: view acceptance ──
acceptancePlacementRouter.get(
  '/',
  validate(placementIdParamsSchema, 'params'),
  acceptanceController.get
);

// ── Student / Company Supervisor: submit acceptance ──
acceptancePlacementRouter.post(
  '/',
  requireRole('STUDENT', 'COMPANY_SUPERVISOR'),
  validate(placementIdParamsSchema, 'params'),
  validate(submitAcceptanceSchema),
  acceptanceController.submit
);

// ── Student / Company Supervisor: resubmit after rejection ──
acceptancePlacementRouter.post(
  '/resubmit',
  requireRole('STUDENT', 'COMPANY_SUPERVISOR'),
  validate(placementIdParamsSchema, 'params'),
  validate(resubmitAcceptanceSchema),
  acceptanceController.resubmit
);

// ── Coordinator: start review ──
acceptancePlacementRouter.post(
  '/review',
  requireRole('COORDINATOR'),
  validate(placementIdParamsSchema, 'params'),
  validate(emptyBodySchema),
  acceptanceController.review
);

// ── Coordinator: reject acceptance ──
acceptancePlacementRouter.post(
  '/reject',
  requireRole('COORDINATOR'),
  validate(placementIdParamsSchema, 'params'),
  validate(rejectAcceptanceSchema),
  acceptanceController.reject
);

// ── Coordinator: verify acceptance ──
acceptancePlacementRouter.post(
  '/verify',
  requireRole('COORDINATOR'),
  validate(placementIdParamsSchema, 'params'),
  validate(emptyBodySchema),
  acceptanceController.verify
);

// ── Coordinator: activate placement (HOD is NOT authorized — not in Stage 05/07 role matrix) ──
acceptancePlacementRouter.post(
  '/activate',
  requireRole('COORDINATOR'),
  validate(placementIdParamsSchema, 'params'),
  validate(emptyBodySchema),
  acceptanceController.activate
);

export { acceptancePlacementRouter, acceptanceListRouter };
export default acceptancePlacementRouter;
