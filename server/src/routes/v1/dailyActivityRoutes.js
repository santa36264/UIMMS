import { Router } from 'express';
import * as ctrl from '../../controllers/dailyActivityController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import {
  activityIdParamsSchema,
  listActivitiesQuerySchema,
  createActivitySchema,
  updateActivitySchema,
} from '../../validators/dailyActivityValidators.js';

/**
 * /api/v1/daily-activities
 *
 *   GET    /daily-activities           AUTHENTICATED (role-scoped)   list activities
 *   GET    /daily-activities/:id       AUTHENTICATED (scope)         get one
 *   POST   /daily-activities           STUDENT                       create
 *   PATCH  /daily-activities/:id       STUDENT (own DRAFT)           update
 *   DELETE /daily-activities/:id       STUDENT (own DRAFT)           delete
 */
const router = Router();
router.use(authenticateRequest);

router.get('/', validate(listActivitiesQuerySchema, 'query'), ctrl.list);

router.get('/:id', validate(activityIdParamsSchema, 'params'), ctrl.getById);

router.post('/', requireRole('STUDENT'), validate(createActivitySchema), ctrl.create);

router.patch(
  '/:id',
  requireRole('STUDENT'),
  validate(activityIdParamsSchema, 'params'),
  validate(updateActivitySchema),
  ctrl.update
);

router.delete(
  '/:id',
  requireRole('STUDENT'),
  validate(activityIdParamsSchema, 'params'),
  ctrl.remove
);

router.post(
  '/:id/submit',
  requireRole('STUDENT'),
  validate(activityIdParamsSchema, 'params'),
  ctrl.submit
);

router.post(
  '/:id/approve',
  validate(activityIdParamsSchema, 'params'),
  ctrl.approve
);

router.post(
  '/:id/return',
  validate(activityIdParamsSchema, 'params'),
  ctrl.returnActivity
);

export default router;
