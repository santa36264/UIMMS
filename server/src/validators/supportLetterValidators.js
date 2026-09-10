import { z } from 'zod';

/**
 * Support letter schemas (Zod v4). `strict()` rejects unknown fields.
 *
 * The generate endpoint requires no body — all fields are server-controlled.
 * The verification endpoint uses a path parameter (opaque QR token).
 */

const uuid = z.string().uuid('Valid UUID required');

// ============================================================
// PATH PARAMS
// ============================================================

export const placementIdParamsSchema = z.object({ id: uuid }).strict();

export const verificationCodeParamsSchema = z
  .object({
    verificationCode: z.string().trim().min(1, 'Verification code required').max(100),
  })
  .strict();

// ============================================================
// GENERATE (no body required — everything server-controlled)
// ============================================================

export const generateSupportLetterSchema = z.object({}).strict();

export default {
  placementIdParamsSchema,
  verificationCodeParamsSchema,
  generateSupportLetterSchema,
};
