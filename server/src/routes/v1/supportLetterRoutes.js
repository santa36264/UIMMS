import { Router } from 'express';
import * as supportLetterController from '../../controllers/supportLetterController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import {
  placementIdParamsSchema,
  generateSupportLetterSchema,
} from '../../validators/supportLetterValidators.js';

/**
 * /api/v1/placements/:id/support-letter
 *
 *   POST   /placements/:id/support-letter    COORDINATOR, HOD  generate letter
 *   GET    /placements/:id/support-letter    placement-scoped  retrieve letter metadata
 *   GET    /placements/:id/support-letter/download  placement-scoped  download PDF
 */
const router = Router({ mergeParams: true });

router.use(authenticateRequest);

router.post(
  '/',
  requireRole('COORDINATOR', 'HOD'),
  validate(placementIdParamsSchema, 'params'),
  validate(generateSupportLetterSchema),
  supportLetterController.generate
);

router.get(
  '/',
  validate(placementIdParamsSchema, 'params'),
  supportLetterController.getByPlacement
);

router.get(
  '/download',
  validate(placementIdParamsSchema, 'params'),
  supportLetterController.downloadPdf
);

export default router;
