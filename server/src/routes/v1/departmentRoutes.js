import { Router } from 'express';
import * as departmentController from '../../controllers/departmentController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole, requirePermission } from '../../middleware/authorize.js';
import { Permissions } from '../../auth/permissions.js';
import {
  listDepartmentsQuerySchema,
  departmentIdParamsSchema,
  createDepartmentSchema,
  updateDepartmentSchema,
  departmentStatusSchema,
} from '../../validators/departmentValidators.js';

/**
 * Department management routes (Phase A — System-fix).
 *
 * /api/v1/departments
 *
 *   GET   /departments           any authenticated user  list (paged, searchable)
 *   GET   /departments/:id       any authenticated user  detail (incl. active HODs)
 *   POST  /departments           COORDINATOR  create
 *   PATCH /departments/:id           COORDINATOR  update
 *   PATCH /departments/:id/status    COORDINATOR  activate / deactivate
 *
 * Security notes:
 *   - Mutations require role COORDINATOR AND permission DEPARTMENT_MANAGE.
 *   - HOD never holds DEPARTMENT_MANAGE (permissions.js), so HOD cannot
 *     create/modify departments.
 *   - Reads remain open to any authenticated user (same as /catalogs/departments).
 */
const router = Router();

router.use(authenticateRequest);

router.get('/', validate(listDepartmentsQuerySchema, 'query'), departmentController.list);

router.get(
  '/:id',
  validate(departmentIdParamsSchema, 'params'),
  departmentController.getById
);

router.post(
  '/',
  requireRole('COORDINATOR'),
  requirePermission(Permissions.DEPARTMENT_MANAGE),
  validate(createDepartmentSchema),
  departmentController.create
);

router.patch(
  '/:id',
  requireRole('COORDINATOR'),
  requirePermission(Permissions.DEPARTMENT_MANAGE),
  validate(departmentIdParamsSchema, 'params'),
  validate(updateDepartmentSchema),
  departmentController.update
);

router.patch(
  '/:id/status',
  requireRole('COORDINATOR'),
  requirePermission(Permissions.DEPARTMENT_MANAGE),
  validate(departmentIdParamsSchema, 'params'),
  validate(departmentStatusSchema),
  departmentController.updateStatus
);

router.delete(
  '/:id',
  requireRole('COORDINATOR'),
  requirePermission(Permissions.DEPARTMENT_MANAGE),
  validate(departmentIdParamsSchema, 'params'),
  departmentController.deleteDept
);

export default router;