import { Router } from 'express';
import * as ctrl from '../../controllers/defenseController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import {
  defenseIdParamsSchema,
  panelMemberIdParamsSchema,
  scoreIdParamsSchema,
  listDefenseSessionsQuerySchema,
  createDefenseSessionSchema,
  updateDefenseSessionSchema,
  addPanelMemberSchema,
  createDefenseScoreSchema,
  updateDefenseScoreSchema,
} from '../../validators/defenseValidators.js';

/**
 * Stage 14 — Defense Management routes
 *
 * /api/v1/defense-sessions
 *   GET  /                          AUTHENTICATED         list (role-scoped)
 *   GET  /:id                       AUTHENTICATED         get one (role-scoped)
 *   POST /                          COORDINATOR, HOD      create session
 *   PATCH /:id                      COORDINATOR, HOD      update metadata
 *   POST /:id/start                 COORDINATOR, HOD      SCHEDULED -> IN_PROGRESS
 *   POST /:id/complete              COORDINATOR, HOD      IN_PROGRESS -> COMPLETED
 *   POST /:id/cancel                COORDINATOR, HOD      SCHEDULED|IN_PROGRESS -> CANCELLED
 *   GET  /:id/panel-members         AUTHENTICATED         list panel (role-scoped)
 *   POST /:id/panel-members         COORDINATOR, HOD      add panel member
 *   DELETE /:id/panel-members/:memberId
 *                                   COORDINATOR, HOD      remove panel member
 *   GET  /:id/scores                AUTHENTICATED         list scores (role-scoped)
 *   POST /:id/scores                PANEL MEMBER          record score
 *   PATCH /:id/scores/:scoreId      RECORDING MEMBER      update own score
 */

export const defenseRouter = Router();
defenseRouter.use(authenticateRequest);

defenseRouter.get(
  '/',
  validate(listDefenseSessionsQuerySchema, 'query'),
  ctrl.list
);

defenseRouter.get(
  '/:id',
  validate(defenseIdParamsSchema, 'params'),
  ctrl.getById
);

defenseRouter.post(
  '/',
  requireRole('COORDINATOR', 'HOD'),
  validate(createDefenseSessionSchema),
  ctrl.create
);

defenseRouter.patch(
  '/:id',
  requireRole('COORDINATOR', 'HOD'),
  validate(defenseIdParamsSchema, 'params'),
  validate(updateDefenseSessionSchema),
  ctrl.update
);

defenseRouter.post(
  '/:id/start',
  requireRole('COORDINATOR', 'HOD'),
  validate(defenseIdParamsSchema, 'params'),
  ctrl.start
);

defenseRouter.post(
  '/:id/complete',
  requireRole('COORDINATOR', 'HOD'),
  validate(defenseIdParamsSchema, 'params'),
  ctrl.complete
);

defenseRouter.post(
  '/:id/cancel',
  requireRole('COORDINATOR', 'HOD'),
  validate(defenseIdParamsSchema, 'params'),
  ctrl.cancel
);

defenseRouter.get(
  '/:id/panel-members',
  validate(defenseIdParamsSchema, 'params'),
  ctrl.listPanelMembers
);

defenseRouter.post(
  '/:id/panel-members',
  requireRole('COORDINATOR', 'HOD'),
  validate(defenseIdParamsSchema, 'params'),
  validate(addPanelMemberSchema),
  ctrl.addPanelMember
);

defenseRouter.delete(
  '/:id/panel-members/:memberId',
  requireRole('COORDINATOR', 'HOD'),
  validate(panelMemberIdParamsSchema, 'params'),
  ctrl.removePanelMember
);

defenseRouter.get(
  '/:id/scores',
  validate(defenseIdParamsSchema, 'params'),
  ctrl.listScores
);

// Scoring is open to any authenticated user; the service derives panel
// membership server-side and rejects non-members with 403.
defenseRouter.post(
  '/:id/scores',
  validate(defenseIdParamsSchema, 'params'),
  validate(createDefenseScoreSchema),
  ctrl.createScore
);

defenseRouter.patch(
  '/:id/scores/:scoreId',
  validate(scoreIdParamsSchema, 'params'),
  validate(updateDefenseScoreSchema),
  ctrl.updateScore
);

export default defenseRouter;