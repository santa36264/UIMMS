import { z } from 'zod';

/**
 * User profile request schemas (Zod).
 *
 * PATCH /users/me accepts ONLY audience-visible profile fields. Authorization,
 * role, department scope, account status, password, security/session fields and
 * foreign keys are never accepted here — `strict()` rejects any unknown field
 * (mass-assignment prevention).
 */

export const updateProfileSchema = z
  .object({
    firstName: z.string().trim().min(1, 'firstName is required').max(100).optional(),
    lastName: z.string().trim().min(1, 'lastName is required').max(100).optional(),
    phone: z.string().trim().max(30).nullable().optional(),
  })
  .strict();

export default { updateProfileSchema };