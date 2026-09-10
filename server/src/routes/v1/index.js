import { Router } from 'express';
import { healthCheck } from '../../controllers/healthController.js';
import authRoutes from './authRoutes.js';
import organizationRoutes from './organizationRoutes.js';
import companySupervisorRoutes from './companySupervisorRoutes.js';
import placementRequestRoutes from './placementRequestRoutes.js';
import placementRoutes from './placementRoutes.js';
import supportLetterRoutes from './supportLetterRoutes.js';
import { acceptancePlacementRouter, acceptanceListRouter } from './acceptanceRoutes.js';
import publicRoutes from './publicRoutes.js';

const router = Router();

// Version prefix is applied at mount time: /api/v1/health
router.get('/health', healthCheck);

// Stage 07 security foundation: authentication endpoints (/api/v1/auth/*)
router.use('/auth', authRoutes);

// Stage 08 — Organization & Placement Request Foundation
router.use('/organizations', organizationRoutes);
router.use('/company-supervisors', companySupervisorRoutes);
router.use('/placement-requests', placementRequestRoutes);

// Stage 10 — Company Acceptance & Placement Activation
// acceptanceListRouter MUST be mounted before /placements/:id so that
// '/placements/acceptance-submissions' is not captured by placement GET /:id.
router.use('/placements/acceptance-submissions', acceptanceListRouter);

// Stage 09 — Placement Lifecycle & Support Letters
router.use('/placements', placementRoutes);
// Support-letter sub-routes nested under /placements/:id/support-letter
router.use('/placements/:id/support-letter', supportLetterRoutes);

// Stage 10 — nested acceptance routes under /placements/:id/acceptance
router.use('/placements/:id/acceptance', acceptancePlacementRouter);

// Public endpoints — no authentication required, rate-limited
router.use('/public', publicRoutes);

// Future modules will be mounted here as they are implemented:
// router.use('/users', userRoutes);
// ...

export default router;