import { Router } from 'express';
import * as internshipPeriodController from '../../controllers/internshipPeriodController.js';
import { authenticateRequest } from '../../middleware/authenticate.js';

/**
 * /api/v1/internship-periods
 *
 * GET /internship-periods          - List all periods
 * GET /internship-periods/current  - Get current active period
 * GET /internship-periods/:id      - Get period by ID
 */
const router = Router();

router.use(authenticateRequest);

// Get current active period (must be before /:id route)
router.get('/current', internshipPeriodController.getCurrent);

// List all periods
router.get('/', internshipPeriodController.list);

// Get period by ID
router.get('/:id', internshipPeriodController.getById);

export default router;
