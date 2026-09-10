import { Router } from 'express';
import * as ctrl from '../../controllers/weeklyReportController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import {
  reportIdParamsSchema,
  listReportsQuerySchema,
  createReportSchema,
  updateReportSchema,
  returnReportSchema,
} from '../../validators/weeklyReportValidators.js';

/**
 * /api/v1/weekly-reports
 *
 *   GET    /weekly-reports              AUTHENTICATED (scope)         list
 *   GET    /weekly-reports/:id          AUTHENTICATED (scope)         get one
 *   POST   /weekly-reports              STUDENT                       create DRAFT
 *   PATCH  /weekly-reports/:id          STUDENT (own DRAFT)           edit
 *   POST   /weekly-reports/:id/submit   STUDENT                       DRAFT/RETURNED → SUBMITTED
 *   POST   /weekly-reports/:id/approve  COMPANY_SUPERVISOR            → APPROVED
 *   POST   /weekly-reports/:id/return   COMPANY_SUPERVISOR            → RETURNED
 */
const router = Router();
router.use(authenticateRequest);

router.get('/', validate(listReportsQuerySchema, 'query'), ctrl.list);

router.get('/:id', validate(reportIdParamsSchema, 'params'), ctrl.getById);

router.post('/', requireRole('STUDENT'), validate(createReportSchema), ctrl.create);

router.patch(
  '/:id',
  requireRole('STUDENT'),
  validate(reportIdParamsSchema, 'params'),
  validate(updateReportSchema),
  ctrl.update
);

router.post(
  '/:id/submit',
  requireRole('STUDENT'),
  validate(reportIdParamsSchema, 'params'),
  ctrl.submit
);

router.post(
  '/:id/approve',
  requireRole('COMPANY_SUPERVISOR'),
  validate(reportIdParamsSchema, 'params'),
  ctrl.approve
);

router.post(
  '/:id/return',
  requireRole('COMPANY_SUPERVISOR'),
  validate(reportIdParamsSchema, 'params'),
  validate(returnReportSchema),
  ctrl.returnReport
);

export default router;
