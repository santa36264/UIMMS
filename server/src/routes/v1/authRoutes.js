import { Router } from 'express';
import * as authController from '../../controllers/authController.js';
import { loginSchema, refreshSchema, logoutSchema } from '../../validators/authValidators.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { loginLimiter, refreshLimiter } from '../../middleware/rateLimiter.js';

/**
 * /api/v1/auth
 *
 * POST /auth/login    PUBLIC    (rate-limited)   JSON: { email, password }
 * POST /auth/refresh  PUBLIC    (rate-limited)   JSON: { refreshToken }
 * POST /auth/logout   AUTHENTICATED              JSON: { refreshToken? }
 * GET  /auth/me       AUTHENTICATED
 */
const router = Router();

router.post('/login', loginLimiter, validate(loginSchema), authController.login);
router.post('/refresh', refreshLimiter, validate(refreshSchema), authController.refresh);
router.post('/logout', authenticateRequest, validate(logoutSchema), authController.logout);
router.get('/me', authenticateRequest, authController.me);

export default router;