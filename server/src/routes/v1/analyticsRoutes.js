import { Router } from 'express';
import * as analyticsController from '../../controllers/analyticsController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { analyticsQuerySchema } from '../../validators/analyticsValidators.js';

/**
 * Analytics routes (Master Fixation).
 *
 * COORDINATOR / HOD only. HOD results are department-scoped server-side.
 *
 * GET /analytics/placements      — counts by status
 * GET /analytics/organizations   — top organizations by placements
 * GET /analytics/supervisors     — top company/academic supervisors
 * GET /analytics/departments     — placements per department
 * GET /analytics/completion      — active/completed + rate
 * GET /analytics/grades          — final-score distribution + pass rate
 */

const analyticsRoutes = Router();
analyticsRoutes.use(authenticateRequest);
analyticsRoutes.use(requireRole('COORDINATOR', 'HOD'));

analyticsRoutes.get('/placements', validate(analyticsQuerySchema, 'query'), analyticsController.placements);
analyticsRoutes.get('/organizations', validate(analyticsQuerySchema, 'query'), analyticsController.organizations);
analyticsRoutes.get('/supervisors', validate(analyticsQuerySchema, 'query'), analyticsController.supervisors);
analyticsRoutes.get('/departments', validate(analyticsQuerySchema, 'query'), analyticsController.departments);
analyticsRoutes.get('/completion', validate(analyticsQuerySchema, 'query'), analyticsController.completion);
analyticsRoutes.get('/grades', validate(analyticsQuerySchema, 'query'), analyticsController.grades);

export default analyticsRoutes;