import { Router } from 'express';
import * as supervisorAssignmentController from '../../controllers/supervisorAssignmentController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole, requirePermission } from '../../middleware/authorize.js';
import { Permissions } from '../../auth/permissions.js';
import {
  supervisorAssignmentIdParamsSchema,
  placementIdParamsSchema,
  listAssignmentsQuerySchema,
  eligibleSupervisorsQuerySchema,
  workloadQuerySchema,
  proposeAssignmentSchema,
  reassignAssignmentSchema,
  approveAssignmentSchema,
  rejectAssignmentSchema,
  adjustAssignmentSchema,
} from '../../validators/supervisorAssignmentValidators.js';

/**
 * Academic Supervisor Assignment (Stage 11) routes.
 *
 * Workflow: COORDINATOR proposes -> HOD reviews -> approves / rejects / adjusts.
 * Reassignment (Coordinator) creates a new PROPOSED record; the previous
 * APPROVED assignment is preserved as history and only ended once the new
 * proposal is approved.
 *
 * Roles / permissions (see permissions.js):
 *   COORDINATOR  — propose, reassign, list eligible supervisors, workload
 *   HOD          — approve / reject / adjust (department-scoped: HOD isolation
 *                  is enforced server-side via HodProfile — see
 *                  supervisorAssignmentService.js §HOD DEPARTMENT SCOPE GUARD
 *                  and tests/stage11-hod-security.mjs)
 *   ACADEMIC_SUPERVISOR — GET /supervisor-assignments/me (own active)
 *   STUDENT      — GET /placements/:id/supervisor-assignment (own placement)
 */

// ============================================================
// MAIN ROUTER (/supervisor-assignments)
// ============================================================

const supervisorAssignmentRouter = Router();
supervisorAssignmentRouter.use(authenticateRequest);

// ── Academic Supervisor: own assignments ──
supervisorAssignmentRouter.get(
  '/me',
  requireRole('ACADEMIC_SUPERVISOR'),
  validate(listAssignmentsQuerySchema, 'query'),
  supervisorAssignmentController.mine
);

// ── Coordinator / HOD: eligible academic supervisors with workload ──
supervisorAssignmentRouter.get(
  '/eligible-supervisors',
  requireRole('COORDINATOR', 'HOD'),
  validate(eligibleSupervisorsQuerySchema, 'query'),
  supervisorAssignmentController.listEligible
);

// ── Coordinator / HOD: workload per supervisor ──
supervisorAssignmentRouter.get(
  '/workload',
  requireRole('COORDINATOR', 'HOD'),
  validate(workloadQuerySchema, 'query'),
  supervisorAssignmentController.workload
);

// ── Coordinator / HOD: list proposals ──
supervisorAssignmentRouter.get(
  '/',
  requireRole('COORDINATOR', 'HOD'),
  validate(listAssignmentsQuerySchema, 'query'),
  supervisorAssignmentController.list
);

// ── Coordinator / HOD: proposal detail ──
supervisorAssignmentRouter.get(
  '/:id',
  requireRole('COORDINATOR', 'HOD'),
  validate(supervisorAssignmentIdParamsSchema, 'params'),
  supervisorAssignmentController.get
);

// ── Coordinator: propose academic supervisor ──
supervisorAssignmentRouter.post(
  '/',
  requireRole('COORDINATOR'),
  requirePermission(Permissions.SUPERVISOR_ASSIGNMENT_PROPOSE),
  validate(proposeAssignmentSchema),
  supervisorAssignmentController.propose
);

// ── Coordinator: propose reassignment while one is active ──
supervisorAssignmentRouter.post(
  '/:id/reassign',
  requireRole('COORDINATOR'),
  requirePermission(Permissions.SUPERVISOR_ASSIGNMENT_REASSIGN),
  validate(supervisorAssignmentIdParamsSchema, 'params'),
  validate(reassignAssignmentSchema),
  supervisorAssignmentController.reassign
);

// ── HOD: approve proposal ──
supervisorAssignmentRouter.post(
  '/:id/approve',
  requireRole('HOD'),
  requirePermission(Permissions.SUPERVISOR_ASSIGNMENT_APPROVE),
  validate(supervisorAssignmentIdParamsSchema, 'params'),
  validate(approveAssignmentSchema),
  supervisorAssignmentController.approve
);

// ── HOD: reject proposal ──
supervisorAssignmentRouter.post(
  '/:id/reject',
  requireRole('HOD'),
  requirePermission(Permissions.SUPERVISOR_ASSIGNMENT_APPROVE),
  validate(supervisorAssignmentIdParamsSchema, 'params'),
  validate(rejectAssignmentSchema),
  supervisorAssignmentController.reject
);

// ── HOD: adjust (change) proposed supervisor ──
supervisorAssignmentRouter.post(
  '/:id/adjust',
  requireRole('HOD'),
  requirePermission(Permissions.SUPERVISOR_ASSIGNMENT_APPROVE),
  validate(supervisorAssignmentIdParamsSchema, 'params'),
  validate(adjustAssignmentSchema),
  supervisorAssignmentController.adjust
);

// ============================================================
// STUDENT ROUTER (/placements/:id/supervisor-assignment)
// ============================================================

const studentSupervisorRouter = Router({ mergeParams: true });
studentSupervisorRouter.use(authenticateRequest);

// ── Student: view own active academic supervisor ──
studentSupervisorRouter.get(
  '/',
  requireRole('STUDENT'),
  validate(placementIdParamsSchema, 'params'),
  supervisorAssignmentController.mySupervisor
);

export { supervisorAssignmentRouter, studentSupervisorRouter };
export default supervisorAssignmentRouter;