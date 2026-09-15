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

/**
 * PATCH /users/:id/roles — Coordinator adds/removes a supplemental role.
 * Phase 2 (multi-role): an account holding HOD may also act as an Academic
 * Supervisor. Only the AS role is manageable here; HOD is managed via
 * /hod-profiles. Roles are NEVER client-chosen beyond this enum.
 */
export const updateUserRoleSchema = z
  .object({
    role: z.enum(['ACADEMIC_SUPERVISOR'], { errorMap: () => ({ message: 'Only ACADEMIC_SUPERVISOR may be toggled via this endpoint' }) }),
    action: z.enum(['add', 'remove'], {
      errorMap: () => ({ message: 'action must be "add" or "remove"' }),
    }),
  })
  .strict();

export default { updateProfileSchema, updateUserRoleSchema };