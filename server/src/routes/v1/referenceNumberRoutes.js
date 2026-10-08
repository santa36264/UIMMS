import { Router } from 'express';
import * as refController from '../../controllers/referenceNumberController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { z } from 'zod';

/**
 * Reference Number Management Routes (Task #3)
 * 
 * GET  /reference-numbers/stats          COORDINATOR  view all counter stats
 * GET  /reference-numbers/peek-next      COORDINATOR  preview next number without incrementing
 * POST /reference-numbers/reset          COORDINATOR  reset a counter (admin operation)
 */

const statsQuerySchema = z.object({
  documentType: z.string().optional(),
  year: z.string().regex(/^\d{4}$/).optional(),
}).strict();

const peekQuerySchema = z.object({
  documentType: z.string().min(1),
  year: z.string().regex(/^\d{4}$/).optional(),
  prefix: z.string().optional(),
  typeCode: z.string().optional(),
}).strict();

const resetSchema = z.object({
  documentType: z.string().min(1),
  year: z.coerce.number().int().min(2000).max(2100),
  newValue: z.coerce.number().int().min(1).optional(),
}).strict();

const router = Router();

router.use(authenticateRequest);
router.use(requireRole('COORDINATOR')); // Admin only

router.get('/stats', validate(statsQuerySchema, 'query'), refController.getStats);
router.get('/peek-next', validate(peekQuerySchema, 'query'), refController.peekNext);
router.post('/reset', validate(resetSchema), refController.resetCounter);

export default router;
