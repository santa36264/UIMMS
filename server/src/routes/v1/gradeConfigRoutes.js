import { Router } from 'express';
import * as gradeConfigController from '../../controllers/gradeConfigController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requirePermission } from '../../middleware/authorize.js';
import { Permissions } from '../../auth/permissions.js';
import {
  gradeConfigIdParamsSchema,
  listGradeConfigsQuerySchema,
  createGradeConfigSchema,
  updateGradeConfigSchema,
} from '../../validators/gradeConfigValidators.js';

/**
 * Grade Configuration management routes (Master Fixation).
 *
 * Manages global weight configuration (no per-department data).
 * Permissions: GRADE_CONFIG_MANAGE (currently held by COORDINATOR + HOD).
 *
 * GET  /grade-configurations              — list (paginated, filterable)
 * GET  /grade-configurations/current       — currently active config
 * GET  /grade-configurations/:id           — get by id
 * POST /grade-configurations               — create (manages active flag)
 * PATCH /grade-configurations/:id          — update / toggle active
 */

const gradeConfigRoutes = Router();
gradeConfigRoutes.use(authenticateRequest);

gradeConfigRoutes.get(
  '/',
  requirePermission(Permissions.GRADE_CONFIG_MANAGE),
  validate(listGradeConfigsQuerySchema, 'query'),
  gradeConfigController.list
);
gradeConfigRoutes.get(
  '/current',
  requirePermission(Permissions.GRADE_CONFIG_MANAGE),
  gradeConfigController.getActive
);
gradeConfigRoutes.get(
  '/:id',
  requirePermission(Permissions.GRADE_CONFIG_MANAGE),
  validate(gradeConfigIdParamsSchema, 'params'),
  gradeConfigController.getById
);
gradeConfigRoutes.post(
  '/',
  requirePermission(Permissions.GRADE_CONFIG_MANAGE),
  validate(createGradeConfigSchema),
  gradeConfigController.create
);
gradeConfigRoutes.patch(
  '/:id',
  requirePermission(Permissions.GRADE_CONFIG_MANAGE),
  validate(gradeConfigIdParamsSchema, 'params'),
  validate(updateGradeConfigSchema),
  gradeConfigController.update
);

export default gradeConfigRoutes;