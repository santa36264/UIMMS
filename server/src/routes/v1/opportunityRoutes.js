import { Router } from 'express';
import * as opportunityController from '../../controllers/opportunityController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import {
  opportunityIdParamsSchema,
  listOpportunitiesQuerySchema,
  createOpportunitySchema,
  updateOpportunitySchema,
} from '../../validators/opportunityValidators.js';

/**
 * Internship Opportunity routes (Master Fixation).
 *
 * GET  /opportunities         — all authenticated roles (browse)
 * GET  /opportunities/:id     — all authenticated roles
 * POST /opportunities         — COORDINATOR, HOD, COMPANY_SUPERVISOR (own org)
 * PATCH /opportunities/:id    — same creators (org-scoped)
 */

const opportunityRoutes = Router();
opportunityRoutes.use(authenticateRequest);

opportunityRoutes.get('/', validate(listOpportunitiesQuerySchema, 'query'), opportunityController.list);
opportunityRoutes.get(
  '/:id',
  validate(opportunityIdParamsSchema, 'params'),
  opportunityController.getById
);
opportunityRoutes.post('/', validate(createOpportunitySchema), opportunityController.create);
opportunityRoutes.patch(
  '/:id',
  validate(opportunityIdParamsSchema, 'params'),
  validate(updateOpportunitySchema),
  opportunityController.update
);

// Phase H — Stipend/allowance info nested under opportunity
opportunityRoutes.get('/:id/stipend',   validate(opportunityIdParamsSchema, 'params'), opportunityController.getStipend);
opportunityRoutes.put('/:id/stipend',   validate(opportunityIdParamsSchema, 'params'), opportunityController.upsertStipend);
opportunityRoutes.delete('/:id/stipend', validate(opportunityIdParamsSchema, 'params'), opportunityController.deleteStipend);

export default opportunityRoutes;