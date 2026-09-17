import { Router } from 'express';
import * as studentController from '../../controllers/studentController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import {
  createStudentSchema,
  listStudentsQuerySchema,
} from '../../validators/studentValidators.js';

/**
 * /api/v1/students
 *
 *   GET  /students   HOD (own dept auto-scoped) | COORDINATOR (all, optional ?departmentId)
 *   POST /students   HOD (own dept locked server-side) | COORDINATOR (must supply departmentId)
 *
 * Security:
 *   - HOD departmentId is ALWAYS derived from HodProfile — the client never
 *     supplies it (mass-assignment prevention).
 *   - Coordinator must supply departmentId explicitly in the body.
 *   - studentId and email uniqueness enforced in the service (409 on conflict).
 *   - Password strength enforced in the service (422 on weak password).
 *   - STUDENT role is assigned server-side — never from client input.
 */
const router = Router();

router.use(authenticateRequest);
router.use(requireRole('HOD', 'COORDINATOR'));

router.get(
  '/',
  validate(listStudentsQuerySchema, 'query'),
  studentController.list
);

router.post(
  '/',
  validate(createStudentSchema),
  studentController.create
);

export default router;
