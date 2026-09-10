import { Router } from 'express';
import * as ctrl from '../../controllers/supervisionVisitController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import {
  visitIdParamsSchema,
  listVisitsQuerySchema,
  createVisitSchema,
  updateVisitSchema,
} from '../../validators/supervisionVisitValidators.js';

/**
 * /api/v1/supervision-visits
 *
 *   GET    /supervision-visits           AUTHENTICATED (scope)          list
 *   GET    /supervision-visits/:id       AUTHENTICATED (scope)          get one
 *   POST   /supervision-visits           ACADEMIC_SUPERVISOR            create
 *   PATCH  /supervision-visits/:id       ACADEMIC_SUPERVISOR (own)      update
 */
const router = Router();
router.use(authenticateRequest);

router.get('/', validate(listVisitsQuerySchema, 'query'), ctrl.list);

router.get('/:id', validate(visitIdParamsSchema, 'params'), ctrl.getById);

router.post('/', requireRole('ACADEMIC_SUPERVISOR'), validate(createVisitSchema), ctrl.create);

router.patch(
  '/:id',
  requireRole('ACADEMIC_SUPERVISOR'),
  validate(visitIdParamsSchema, 'params'),
  validate(updateVisitSchema),
  ctrl.update
);

export default router;
