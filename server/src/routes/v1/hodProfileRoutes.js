import { Router } from 'express';
import * as hodProfileController from '../../controllers/hodProfileController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole, requirePermission } from '../../middleware/authorize.js';
import { Permissions } from '../../auth/permissions.js';
import {
  hodProfileIdParamsSchema,
  listHodProfilesQuerySchema,
  createHodProfileSchema,
  updateHodProfileSchema,
  updateHodProfileStatusSchema,
} from '../../validators/hodProfileValidators.js';

/**
 * HOD Profile management routes (Stage 11 FIX).
 *
 * /api/v1/hod-profiles
 *
 *   GET   /hod-profiles              COORDINATOR  list all HOD profiles
 *   GET   /hod-profiles/:id          COORDINATOR  get one profile
 *   POST  /hod-profiles              COORDINATOR  create HOD user + profile
 *   PATCH /hod-profiles/:id          COORDINATOR  update department assignment
 *   PATCH /hod-profiles/:id/status   COORDINATOR  activate / deactivate
 *
 * Security notes:
 *   - Only COORDINATOR (with hod-profile:manage permission) may manage HOD profiles.
 *   - HOD users cannot create, modify, or view other HOD profiles.
 *   - A normal user MUST NOT be able to assign themselves as HOD of any department.
 *   - Deactivation preserves historical records and revokes HOD scope on next action.
 */
const router = Router();

router.use(authenticateRequest);
router.use(requireRole('COORDINATOR'));
router.use(requirePermission(Permissions.HOD_PROFILE_MANAGE));

router.get(
  '/',
  validate(listHodProfilesQuerySchema, 'query'),
  hodProfileController.list
);

router.get(
  '/:id',
  validate(hodProfileIdParamsSchema, 'params'),
  hodProfileController.getById
);

router.post(
  '/',
  validate(createHodProfileSchema),
  hodProfileController.create
);

router.patch(
  '/:id',
  validate(hodProfileIdParamsSchema, 'params'),
  validate(updateHodProfileSchema),
  hodProfileController.update
);

router.patch(
  '/:id/status',
  validate(hodProfileIdParamsSchema, 'params'),
  validate(updateHodProfileStatusSchema),
  hodProfileController.updateStatus
);

export default router;
