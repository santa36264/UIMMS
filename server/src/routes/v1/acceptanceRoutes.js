import { Router } from 'express';
import * as acceptanceController from '../../controllers/acceptanceController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { uploadLimiter } from '../../middleware/rateLimiter.js';
import { uploadDocumentFile } from '../../utils/storageProvider.js';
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
 *   POST   /placements/:id/acceptance              STUDENT, COMPANY_SUPERVISOR (own; multipart file)
 *   POST   /placements/:id/acceptance/resubmit     STUDENT, COMPANY_SUPERVISOR (after rejection; multipart file)
 *
 * Coordinator / HOD (HOD department-scoped):
 *   GET    /placements/acceptance-submissions      COORDINATOR (list all)
 *   GET    /placements/:id/acceptance/detail       COORDINATOR, HOD (full detail)
 *   POST   /placements/:id/acceptance/review       COORDINATOR, HOD
 *   POST   /placements/:id/acceptance/verify       COORDINATOR, HOD
 *   POST   /placements/:id/acceptance/reject       COORDINATOR, HOD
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

// ── Coordinator / HOD (dept-scoped): full detail view ──
acceptancePlacementRouter.get(
  '/detail',
  requireRole('COORDINATOR', 'HOD'),
  validate(placementIdParamsSchema, 'params'),
  acceptanceController.getDetail
);

// ── Student / Company Supervisor / Coordinator: view acceptance ──
acceptancePlacementRouter.get(
  '/',
  validate(placementIdParamsSchema, 'params'),
  acceptanceController.get
);

// ── Student / Company Supervisor: submit acceptance (multipart file) ──
acceptancePlacementRouter.post(
  '/',
  requireRole('STUDENT', 'COMPANY_SUPERVISOR'),
  validate(placementIdParamsSchema, 'params'),
  uploadLimiter,
  uploadDocumentFile('file'),
  validate(submitAcceptanceSchema),
  acceptanceController.submit
);

// ── Student / Company Supervisor: resubmit after rejection (multipart file) ──
acceptancePlacementRouter.post(
  '/resubmit',
  requireRole('STUDENT', 'COMPANY_SUPERVISOR'),
  validate(placementIdParamsSchema, 'params'),
  uploadLimiter,
  uploadDocumentFile('file'),
  validate(resubmitAcceptanceSchema),
  acceptanceController.resubmit
);

// ── Coordinator / HOD (dept-scoped): start review ──
acceptancePlacementRouter.post(
  '/review',
  requireRole('COORDINATOR', 'HOD'),
  validate(placementIdParamsSchema, 'params'),
  validate(emptyBodySchema),
  acceptanceController.review
);

// ── Coordinator / HOD (dept-scoped): reject acceptance ──
acceptancePlacementRouter.post(
  '/reject',
  requireRole('COORDINATOR', 'HOD'),
  validate(placementIdParamsSchema, 'params'),
  validate(rejectAcceptanceSchema),
  acceptanceController.reject
);

// ── Coordinator / HOD (dept-scoped): verify acceptance ──
acceptancePlacementRouter.post(
  '/verify',
  requireRole('COORDINATOR', 'HOD'),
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

// ============================================================
// TASK #5: COMPANY ACCEPTANCE LETTER VERIFICATION ROUTES
// ============================================================

// ── Get detailed acceptance info with company official and stipend details ──
acceptancePlacementRouter.get(
  '/details',
  validate(placementIdParamsSchema, 'params'),
  acceptanceController.getDetails
);

// ── Update company official details and stipend information ──
acceptancePlacementRouter.patch(
  '/official-details',
  validate(placementIdParamsSchema, 'params'),
  acceptanceController.updateOfficialDetails
);

// ── Verify company stamp on acceptance letter (COORDINATOR/HOD) ──
acceptancePlacementRouter.post(
  '/verify-stamp',
  requireRole('COORDINATOR', 'HOD'),
  validate(placementIdParamsSchema, 'params'),
  acceptanceController.verifyStamp
);

export { acceptancePlacementRouter, acceptanceListRouter };
export default acceptancePlacementRouter;
