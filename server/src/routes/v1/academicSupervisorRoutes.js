import { Router } from 'express';
import * as ctrl from '../../controllers/academicSupervisorController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole, requirePermission } from '../../middleware/authorize.js';
import { Permissions } from '../../auth/permissions.js';
import {
  academicSupervisorIdParamsSchema,
  listAcademicSupervisorsQuerySchema,
  createAcademicSupervisorSchema,
  updateAcademicSupervisorSchema,
  academicSupervisorStatusSchema,
} from '../../validators/academicSupervisorValidators.js';

/**
 * Academic Supervisor management routes (Option A).
 *
 * /api/v1/academic-supervisors
 *
 *   GET    /                 COORDINATOR | HOD   list (HOD scoped to own dept)
 *   GET    /:id              COORDINATOR | HOD   get one (HOD scope enforced)
 *   POST   /                 COORDINATOR | HOD   create (HOD dept auto-locked)
 *   PATCH  /:id              COORDINATOR | HOD   update name/email/specialization
 *   PATCH  /:id/status       COORDINATOR | HOD   activate / deactivate
 */

const router = Router();
router.use(authenticateRequest);
router.use(requireRole('COORDINATOR', 'HOD'));
router.use(requirePermission(Permissions.ACADEMIC_SUPERVISOR_MANAGE));

router.get(
  '/',
  validate(listAcademicSupervisorsQuerySchema, 'query'),
  ctrl.list
);

router.get(
  '/:id',
  validate(academicSupervisorIdParamsSchema, 'params'),
  ctrl.getById
);

router.post(
  '/',
  validate(createAcademicSupervisorSchema),
  ctrl.create
);

router.patch(
  '/:id',
  validate(academicSupervisorIdParamsSchema, 'params'),
  validate(updateAcademicSupervisorSchema),
  ctrl.update
);

router.patch(
  '/:id/status',
  validate(academicSupervisorIdParamsSchema, 'params'),
  validate(academicSupervisorStatusSchema),
  ctrl.updateStatus
);

export default router;
