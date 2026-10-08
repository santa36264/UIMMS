import { Router } from 'express';
import * as authController from '../../controllers/authController.js';
import {
  loginSchema,
  refreshSchema,
  logoutSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  activateAccountSchema,
  resendActivationSchema,
} from '../../validators/authValidators.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { loginLimiter, refreshLimiter, passwordLimiter, uploadLimiter } from '../../middleware/rateLimiter.js';
import { uploadSinglePhoto } from '../../middleware/photoUpload.js';

/**
 * /api/v1/auth
 *
 * POST /auth/login              PUBLIC    (rate-limited)   JSON: { email, password }
 * POST /auth/refresh            PUBLIC    (rate-limited)   JSON: { refreshToken }
 * POST /auth/logout             AUTHENTICATED              JSON: { refreshToken? }
 * GET  /auth/me                 AUTHENTICATED
 * POST /auth/change-password    AUTHENTICATED (rate-limited) { currentPassword, newPassword }
 * POST /auth/forgot-password    PUBLIC      (rate-limited) { email }
 * POST /auth/reset-password     PUBLIC      (rate-limited) { token, newPassword }
 * POST /auth/activate           PUBLIC      (rate-limited) { token, newPassword }
 * POST /auth/resend-activation  PUBLIC      (rate-limited) { email }
 * POST /auth/me/photo           AUTHENTICATED (rate-limited, multipart) field: photo
 */
const router = Router();

router.post('/login', loginLimiter, validate(loginSchema), authController.login);
router.post('/refresh', refreshLimiter, validate(refreshSchema), authController.refresh);
router.post('/logout', authenticateRequest, validate(logoutSchema), authController.logout);
router.get('/me', authenticateRequest, authController.me);

// Phase 3 — account security: password management + profile photo
router.post(
  '/change-password',
  authenticateRequest,
  passwordLimiter,
  validate(changePasswordSchema),
  authController.changePassword
);
router.post(
  '/forgot-password',
  passwordLimiter,
  validate(forgotPasswordSchema),
  authController.forgotPassword
);
router.post(
  '/reset-password',
  passwordLimiter,
  validate(resetPasswordSchema),
  authController.resetPassword
);

// Account activation routes
router.post(
  '/activate',
  passwordLimiter,
  validate(activateAccountSchema),
  authController.activateAccount
);
router.post(
  '/resend-activation',
  passwordLimiter,
  validate(resendActivationSchema),
  authController.resendActivation
);

router.post(
  '/me/photo',
  authenticateRequest,
  uploadLimiter,
  uploadSinglePhoto,
  authController.updatePhoto
);

export default router;