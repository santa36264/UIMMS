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
 * Workflow: a proposal is raised, then reviewed by the COUNTERPARTY:
 *   COORDINATOR proposes -> HOD of that placement's department approves.
 *   HOD proposes (own department only) -> COORDINATOR approves.
 * A proposer can never review their own proposal, so every approval is
 * countersigned by the other party.
 *
 * Reassignment (either party) creates a new PROPOSED record; the previous
 * APPROVED assignment is preserved as history and only ended once the new
 * proposal is approved.
 *
 * Roles / permissions (see permissions.js):
 *   COORDINATOR  — propose, reassign, list eligible supervisors, workload,
 *                  and review HOD proposals
 *   HOD          — propose + reassign within their OWN department (student and
 *                  adviser must both be in that department), and review
 *                  COORDINATOR proposals for their own department.
 *                  Department isolation is enforced server-side via
 *                  HodProfile — see supervisorAssignmentService.js
 *                  §HOD DEPARTMENT SCOPE GUARD / §HOD PROPOSE SCOPE and
 *                  tests/stage11-hod-security.mjs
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

// ── Coordinator / HOD: propose academic supervisor ──
// COORDINATOR may pair any adviser with any placement.
// HOD is restricted to their OWN department on both sides (enforced in
// supervisorAssignmentService.js §HOD PROPOSE SCOPE).
supervisorAssignmentRouter.post(
  '/',
  requireRole('COORDINATOR', 'HOD'),
  requirePermission(Permissions.SUPERVISOR_ASSIGNMENT_PROPOSE),
  validate(proposeAssignmentSchema),
  supervisorAssignmentController.propose
);

// ── Propose reassignment while one is active ──
supervisorAssignmentRouter.post(
  '/:id/reassign',
  requireRole('COORDINATOR', 'HOD'),
  requirePermission(Permissions.SUPERVISOR_ASSIGNMENT_REASSIGN),
  validate(supervisorAssignmentIdParamsSchema, 'params'),
  validate(reassignAssignmentSchema),
  supervisorAssignmentController.reassign
);

// ── Review: approve / reject / adjust ──
// Review authority is the COUNTERPARTY: whoever did not propose the record
// (see supervisorAssignmentService.js §REVIEW AUTHORITY), so a proposer can
// never sign off their own proposal.
supervisorAssignmentRouter.post(
  '/:id/approve',
  requireRole('HOD', 'COORDINATOR'),
  requirePermission(Permissions.SUPERVISOR_ASSIGNMENT_APPROVE),
  validate(supervisorAssignmentIdParamsSchema, 'params'),
  validate(approveAssignmentSchema),
  supervisorAssignmentController.approve
);

supervisorAssignmentRouter.post(
  '/:id/reject',
  requireRole('HOD', 'COORDINATOR'),
  requirePermission(Permissions.SUPERVISOR_ASSIGNMENT_APPROVE),
  validate(supervisorAssignmentIdParamsSchema, 'params'),
  validate(rejectAssignmentSchema),
  supervisorAssignmentController.reject
);

// Adjust: the counterparty swaps the proposed supervisor. The original record
// becomes REJECTED and the replacement is returned as a pending `proposal`
// (never self-approved by the adjuster).
supervisorAssignmentRouter.post(
  '/:id/adjust',
  requireRole('HOD', 'COORDINATOR'),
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