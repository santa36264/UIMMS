import { Router } from 'express';
import { healthCheck } from '../../controllers/healthController.js';
import authRoutes from './authRoutes.js';
import organizationRoutes from './organizationRoutes.js';
import companySupervisorRoutes from './companySupervisorRoutes.js';
import placementRequestRoutes from './placementRequestRoutes.js';

const router = Router();

// Version prefix is applied at mount time: /api/v1/health
router.get('/health', healthCheck);

// Stage 07 security foundation: authentication endpoints (/api/v1/auth/*)
router.use('/auth', authRoutes);

// Stage 08 — Organization & Placement Request Foundation
router.use('/organizations', organizationRoutes);
router.use('/company-supervisors', companySupervisorRoutes);
router.use('/placement-requests', placementRequestRoutes);

// Future modules will be mounted here as they are implemented:
// router.use('/users', userRoutes);
// ...

export default router;