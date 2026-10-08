import { Router } from 'express';
import * as documentController from '../../controllers/documentController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { uploadLimiter } from '../../middleware/rateLimiter.js';
import { uploadDocumentFile } from '../../utils/storageProvider.js';
import {
  documentIdParamsSchema,
  reviewDocumentSchema,
} from '../../validators/documentValidators.js';

/**
 * Document routes (Master Fixation + Task #4 Versioning).
 *
 * GET /documents/:id              — metadata (placement-scoped)
 * GET /documents/:id/file         — authorized download (content stream; ADR-SEC-09)
 * GET /documents/:id/history      — version history (Task #4)
 * PATCH /documents/:id            — verify/reject (COORDINATOR, HOD dept-scoped)
 */

const documentRouter = Router();
documentRouter.use(authenticateRequest);

documentRouter.get('/:id', validate(documentIdParamsSchema, 'params'), documentController.get);
documentRouter.get('/:id/file', validate(documentIdParamsSchema, 'params'), documentController.download);
documentRouter.get('/:id/history', validate(documentIdParamsSchema, 'params'), documentController.getVersionHistory);
documentRouter.patch(
  '/:id',
  validate(documentIdParamsSchema, 'params'),
  validate(reviewDocumentSchema),
  documentController.review
);

export default documentRouter;