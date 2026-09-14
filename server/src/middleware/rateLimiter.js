import { rateLimit } from 'express-rate-limit';
import env from '../config/env.js';
import { ErrorCodes } from '../utils/AppError.js';

/**
 * Centralized rate limiting (express-rate-limit).
 *
 * Limits are CONFIGURABLE via environment (see RATE_LIMIT in config/env.js);
 * defaults are deliberately generous so normal university use is never blocked.
 * Sensitive endpoints (login, refresh, password ops, public verification, upload)
 * use tighter limits. Envelope on 429 matches the API error contract.
 *
 * In development (NODE_ENV=development) all limiters are replaced with a
 * pass-through no-op so repeated logins never get blocked.
 */

const isDev = process.env.NODE_ENV === 'development';

// Pass-through middleware used in development instead of real limiters.
const noopLimiter = (_req, _res, next) => next();

const rateLimitMessage = {
  success: false,
  code: ErrorCodes.RATE_LIMITED,
  message: 'Too many requests. Please try again later.',
  errors: null,
};

function limiter({ windowMs, limit }) {
  if (isDev) return noopLimiter;
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true, // draft-7 RateLimit headers
    legacyHeaders: false,
    message: rateLimitMessage,
    statusCode: 429,
  });
}

const rl = env.RATE_LIMIT;

/** Mild global API limiter (availability guard). */
export const apiLimiter = limiter({
  windowMs: rl.API_WINDOW_MS,
  limit: rl.API_MAX,
});

/** POST /auth/login — credential brute-force protection. */
export const loginLimiter = limiter({
  windowMs: rl.LOGIN_WINDOW_MS,
  limit: rl.LOGIN_MAX,
});

/** POST /auth/refresh — refresh-token guessing / abuse protection. */
export const refreshLimiter = limiter({
  windowMs: rl.REFRESH_WINDOW_MS,
  limit: rl.REFRESH_MAX,
});

/** Future password operations (change/reset). Reserved for the users module. */
export const passwordLimiter = limiter({
  windowMs: rl.PASSWORD_WINDOW_MS,
  limit: rl.PASSWORD_MAX,
});

/** Public support-letter QR verification. */
export const publicVerificationLimiter = limiter({
  windowMs: rl.PUBLIC_WINDOW_MS,
  limit: rl.PUBLIC_MAX,
});

/** File-upload endpoints. */
export const uploadLimiter = limiter({
  windowMs: rl.UPLOAD_WINDOW_MS,
  limit: rl.UPLOAD_MAX,
});

export default {
  apiLimiter,
  loginLimiter,
  refreshLimiter,
  passwordLimiter,
  publicVerificationLimiter,
  uploadLimiter,
};