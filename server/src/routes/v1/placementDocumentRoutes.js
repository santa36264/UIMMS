import { Router } from 'express';
import * as documentController from '../../controllers/documentController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { uploadLimiter } from '../../middleware/rateLimiter.js';
import { uploadDocumentFile } from '../../utils/storageProvider.js';
import {
  placementIdParamsSchema,
  listDocumentsQuerySchema,
  uploadDocumentSchema,
} from '../../validators/documentValidators.js';

/**
 * Placement-scoped document routes (Master Fixation).
 *
 * GET  /placements/:id/documents  — list placement documents (access-scoped)
 * POST /placements/:id/documents  — upload (multipart; uploadLimiter; ADR-SEC-09)
 */

const placementDocumentRouter = Router({ mergeParams: true });
placementDocumentRouter.use(authenticateRequest);
placementDocumentRouter.use(validate(placementIdParamsSchema, 'params'));

placementDocumentRouter.get('/', validate(listDocumentsQuerySchema), documentController.list);
placementDocumentRouter.post(
  '/',
  uploadLimiter,
  uploadDocumentFile('file'),
  validate(uploadDocumentSchema),
  documentController.upload
);

export default placementDocumentRouter;