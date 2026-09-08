import { Router } from 'express';
import { healthCheck } from '../../controllers/healthController.js';

const router = Router();

// Version prefix is applied at mount time: /api/v1/health
router.get('/health', healthCheck);

// Future modules will be mounted here as they are implemented:
// router.use('/auth', authRoutes);
// router.use('/users', userRoutes);
// ...

export default router;
