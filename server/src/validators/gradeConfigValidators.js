import { z } from 'zod';

/**
 * Grade Configuration request schemas (Zod).
 * `strict()` rejects unknown fields (mass-assignment prevention).
 *
 * Weight fields are normalized to floats; the service enforces the
 * 0..1 range and sum-to-1 rule (same invariant the final-result calculator
 * relies on). No academic values are invented here — the schema only carries
 * configuration data types.
 */

const uuid = z.uuid('Valid UUID required');

export const gradeConfigIdParamsSchema = z.object({ id: uuid }).strict();

const weight = z.coerce.number().min(0).max(1);

export const listGradeConfigsQuerySchema = z
  .object({
    isActive: z
      .enum(['true', 'false'], 'isActive must be true or false')
      .transform((v) => v === 'true')
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z.enum(['createdAt', 'effectiveFrom', 'name']).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict();

const dateTimeField = z.string().datetime({ offset: true }).or(z.string().datetime()).optional();

export const createGradeConfigSchema = z
  .object({
    name: z.string().trim().min(1, 'name is required').max(100),
    companyWeight: weight,
    academicWeight: weight,
    defenseWeight: weight,
    minimumPassScore: z.coerce.number().min(0).default(60),
    isActive: z.boolean().default(true),
    effectiveFrom: z.union([
      z.string().datetime({ offset: true }).transform((v) => new Date(v)),
      z.coerce.date(),
    ]),
    effectiveTo: z.union([
      z.string().datetime({ offset: true }).transform((v) => new Date(v)),
      z.coerce.date(),
    ]).optional(),
  })
  .strict();

export const updateGradeConfigSchema = z
  .object({
    name: z.string().trim().min(1, 'name is required').max(100).optional(),
    companyWeight: weight.optional(),
    academicWeight: weight.optional(),
    defenseWeight: weight.optional(),
    minimumPassScore: z.coerce.number().min(0).optional(),
    isActive: z.boolean().optional(),
    effectiveFrom: z.union([
      z.string().datetime({ offset: true }).transform((v) => new Date(v)),
      z.coerce.date(),
    ]).optional(),
    effectiveTo: z.union([
      z.string().datetime({ offset: true }).transform((v) => new Date(v)),
      z.coerce.date(),
    ]).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'No update fields provided' });

export default {
  gradeConfigIdParamsSchema,
  listGradeConfigsQuerySchema,
  createGradeConfigSchema,
  updateGradeConfigSchema,
};