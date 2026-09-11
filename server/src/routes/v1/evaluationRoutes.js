import { Router } from 'express';
import * as ctrl from '../../controllers/evaluationController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import {
  evaluationIdParamsSchema,
  templateIdParamsSchema,
  listEvaluationsQuerySchema,
  listTemplatesQuerySchema,
  createEvaluationSchema,
  updateEvaluationSchema,
  submitEvaluationSchema,
} from '../../validators/evaluationValidators.js';

/**
 * Stage 13 — Evaluation routes
 *
 * /api/v1/evaluation-templates
 *   GET  /                  AUTHENTICATED          list active templates
 *   GET  /:id               AUTHENTICATED          get template + criteria
 *
 * /api/v1/evaluations
 *   GET  /                  AUTHENTICATED          list (role-scoped)
 *   GET  /:id               AUTHENTICATED          get one (role-scoped)
 *   POST /                  COMPANY_SUPERVISOR
 *                           ACADEMIC_SUPERVISOR    create evaluation
 *   PATCH /:id              COMPANY_SUPERVISOR
 *                           ACADEMIC_SUPERVISOR    update DRAFT evaluation
 *   POST /:id/submit        COMPANY_SUPERVISOR
 *                           ACADEMIC_SUPERVISOR    submit evaluation
 *   POST /:id/review        COORDINATOR            mark SUBMITTED → REVIEWED
 *   POST /:id/publish       COORDINATOR            mark REVIEWED → PUBLISHED
 */

export const templateRouter = Router();
templateRouter.use(authenticateRequest);

templateRouter.get(
  '/',
  validate(listTemplatesQuerySchema, 'query'),
  ctrl.listTemplates
);
templateRouter.get(
  '/:id',
  validate(templateIdParamsSchema, 'params'),
  ctrl.getTemplate
);

export const evaluationRouter = Router();
evaluationRouter.use(authenticateRequest);

evaluationRouter.get(
  '/',
  validate(listEvaluationsQuerySchema, 'query'),
  ctrl.list
);

evaluationRouter.get(
  '/:id',
  validate(evaluationIdParamsSchema, 'params'),
  ctrl.getById
);

evaluationRouter.post(
  '/',
  requireRole('COMPANY_SUPERVISOR', 'ACADEMIC_SUPERVISOR'),
  validate(createEvaluationSchema),
  ctrl.create
);

evaluationRouter.patch(
  '/:id',
  requireRole('COMPANY_SUPERVISOR', 'ACADEMIC_SUPERVISOR'),
  validate(evaluationIdParamsSchema, 'params'),
  validate(updateEvaluationSchema),
  ctrl.update
);

evaluationRouter.post(
  '/:id/submit',
  requireRole('COMPANY_SUPERVISOR', 'ACADEMIC_SUPERVISOR'),
  validate(evaluationIdParamsSchema, 'params'),
  validate(submitEvaluationSchema),
  ctrl.submit
);

evaluationRouter.post(
  '/:id/review',
  requireRole('COORDINATOR'),
  validate(evaluationIdParamsSchema, 'params'),
  ctrl.review
);

evaluationRouter.post(
  '/:id/publish',
  requireRole('COORDINATOR'),
  validate(evaluationIdParamsSchema, 'params'),
  ctrl.publish
);

export default { templateRouter, evaluationRouter };
