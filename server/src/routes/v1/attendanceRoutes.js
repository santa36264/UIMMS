import { Router } from 'express';
import * as ctrl from '../../controllers/attendanceController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import {
  attendanceIdParamsSchema,
  listAttendanceQuerySchema,
  createAttendanceSchema,
  updateAttendanceSchema,
} from '../../validators/attendanceValidators.js';

/**
 * /api/v1/attendance
 *
 *   GET    /attendance           AUTHENTICATED (scope)                         list
 *   GET    /attendance/:id       AUTHENTICATED (scope)                         get one
 *   POST   /attendance           COORDINATOR / HOD / COMPANY_SUPERVISOR / AS   record
 *   PATCH  /attendance/:id       COORDINATOR / HOD / COMPANY_SUPERVISOR / AS   update
 */
const router = Router();
router.use(authenticateRequest);

router.get('/', validate(listAttendanceQuerySchema, 'query'), ctrl.list);

router.get('/:id', validate(attendanceIdParamsSchema, 'params'), ctrl.getById);

router.post(
  '/',
  requireRole('COORDINATOR', 'HOD', 'COMPANY_SUPERVISOR', 'ACADEMIC_SUPERVISOR'),
  validate(createAttendanceSchema),
  ctrl.create
);

router.patch(
  '/:id',
  requireRole('COORDINATOR', 'HOD', 'COMPANY_SUPERVISOR', 'ACADEMIC_SUPERVISOR'),
  validate(attendanceIdParamsSchema, 'params'),
  validate(updateAttendanceSchema),
  ctrl.update
);

export default router;
