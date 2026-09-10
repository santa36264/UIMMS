import { Router } from 'express';
import * as publicController from '../../controllers/publicController.js';
import { validate } from '../../middleware/validate.js';
import { publicVerificationLimiter } from '../../middleware/rateLimiter.js';
import { verificationCodeParamsSchema } from '../../validators/supportLetterValidators.js';

/**
 * /api/v1/public
 *
 * Public endpoints — no authentication required.
 * Rate-limited via the public verification limiter.
 *
 *   GET /public/support-letters/:verificationCode  PUBLIC  verify support letter
 */
const router = Router();

router.get(
  '/support-letters/:verificationCode',
  publicVerificationLimiter,
  validate(verificationCodeParamsSchema, 'params'),
  publicController.verify
);

export default router;
