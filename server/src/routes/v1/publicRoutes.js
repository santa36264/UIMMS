import { Router } from 'express';
import * as publicController from '../../controllers/publicController.js';
import * as magicLinkController from '../../controllers/magicLinkController.js';
import { validate } from '../../middleware/validate.js';
import { publicVerificationLimiter } from '../../middleware/rateLimiter.js';
import { verificationCodeParamsSchema } from '../../validators/supportLetterValidators.js';
import {
  tokenParamsSchema,
  submitMagicLinkEvaluationSchema,
} from '../../validators/magicLinkValidators.js';

/**
 * /api/v1/public
 *
 * Public endpoints — no authentication required.
 * Rate-limited via the public verification limiter.
 *
 *   GET  /public/support-letters/:verificationCode     PUBLIC  verify support letter
 *   GET  /public/company-evaluations/:token            PUBLIC  token-bound eval form
 *   POST /public/company-evaluations/:token            PUBLIC  token-bound eval submit
 */
const router = Router();

router.get(
  '/support-letters/:verificationCode',
  publicVerificationLimiter,
  validate(verificationCodeParamsSchema, 'params'),
  publicController.verify
);

router.get(
  '/company-evaluations/:token',
  publicVerificationLimiter,
  validate(tokenParamsSchema, 'params'),
  magicLinkController.getForm
);

router.post(
  '/company-evaluations/:token',
  publicVerificationLimiter,
  validate(tokenParamsSchema, 'params'),
  validate(submitMagicLinkEvaluationSchema),
  magicLinkController.submit
);

export default router;
