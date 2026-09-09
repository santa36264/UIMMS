import { z } from 'zod';
import env from '../config/env.js';

/**
 * Auth request schemas (Zod). Malformed input -> 422 VALIDATION_ERROR.
 * `strict()` rejects unknown fields (mass-assignment prevention).
 */

const { MIN_LENGTH: minLength, MAX_LENGTH: maxLength } = env.PASSWORD_POLICY;

export const loginSchema = z
  .object({
    email: z.email('Invalid email address').max(255),
    password: z.string().min(1, 'Password is required').max(maxLength),
  })
  .strict();

export const refreshSchema = z
  .object({
    refreshToken: z.string().min(1, 'refreshToken is required'),
  })
  .strict();

export const logoutSchema = z
  .object({
    // Optional: the session's refresh token to revoke. When omitted, all of the
    // authenticated user's refresh sessions are revoked (logout everywhere).
    refreshToken: z.string().min(1).optional(),
  })
  .strict();

export default { loginSchema, refreshSchema, logoutSchema };