import { z } from 'zod';

/**
 * Analytics query schema (Zod). `strict()` rejects unknown params.
 * departmentId (optional) filters the COORDINATOR view; HOD scope is always
 * derived server-side.
 */

export const analyticsQuerySchema = z
  .object({
    departmentId: z.uuid('Valid UUID required').optional(),
  })
  .strict();

export default { analyticsQuerySchema };