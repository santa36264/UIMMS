import { Router } from 'express';
import * as companySupervisorController from '../../controllers/companySupervisorController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import {
  companySupervisorIdParamsSchema,
  listCompanySupervisorsQuerySchema,
  createCompanySupervisorSchema,
  updateCompanySupervisorSchema,
  updateCompanySupervisorStatusSchema,
  myStudentsQuerySchema,
  myPlacementsQuerySchema,
} from '../../validators/companySupervisorValidators.js';

/**
 * /api/v1/company-supervisors
 *
 *   GET   /company-supervisors              COORDINATOR, HOD  list/search/filter
 *   GET   /company-supervisors/:id          COORDINATOR, HOD / own COMPANY_SUPERVISOR
 *   POST  /company-supervisors              COORDINATOR, HOD  create account + profile
 *   PATCH /company-supervisors/:id          COORDINATOR, HOD  update profile
 *   PATCH /company-supervisors/:id/status   COORDINATOR, HOD  activate/deactivate
 *   GET   /company-supervisors/me           COMPANY_SUPERVISOR (own)
 *   GET   /company-supervisors/me/students  COMPANY_SUPERVISOR (own org placements)
 *   GET   /company-supervisors/me/placements COMPANY_SUPERVISOR (own)
 *
 * Note: `/me/*` routes are declared before `/:id` so Express does not treat
 * `me` as an id segment.
 */
const router = Router();

router.use(authenticateRequest);

router.get(
  '/me/students',
  requireRole('COMPANY_SUPERVISOR'),
  validate(myStudentsQuerySchema, 'query'),
  companySupervisorController.ownStudents
);

router.get(
  '/me/placements',
  requireRole('COMPANY_SUPERVISOR'),
  validate(myPlacementsQuerySchema, 'query'),
  companySupervisorController.ownPlacements
);

router.get('/me', requireRole('COMPANY_SUPERVISOR'), companySupervisorController.ownProfile);

router.get(
  '/',
  requireRole('COORDINATOR', 'HOD'),
  validate(listCompanySupervisorsQuerySchema, 'query'),
  companySupervisorController.list
);

router.get(
  '/:id',
  validate(companySupervisorIdParamsSchema, 'params'),
  companySupervisorController.getById
);

router.post(
  '/',
  requireRole('COORDINATOR', 'HOD'),
  validate(createCompanySupervisorSchema),
  companySupervisorController.create
);

router.patch(
  '/:id',
  requireRole('COORDINATOR', 'HOD'),
  validate(companySupervisorIdParamsSchema, 'params'),
  validate(updateCompanySupervisorSchema),
  companySupervisorController.update
);

router.patch(
  '/:id/status',
  requireRole('COORDINATOR', 'HOD'),
  validate(companySupervisorIdParamsSchema, 'params'),
  validate(updateCompanySupervisorStatusSchema),
  companySupervisorController.updateStatus
);

export default router;