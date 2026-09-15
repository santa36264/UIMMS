import { z } from 'zod';

/**
 * Department management schemas (Phase A — System-fix).
 * `strict()` rejects unknown params/fields.
 */

export const listDepartmentsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(20),
    search: z.string().trim().max(120).optional(),
    isActive: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    sortBy: z.enum(['name', 'code', 'createdAt']).default('name'),
    sortOrder: z.enum(['asc', 'desc']).default('asc'),
  })
  .strict();

export const departmentIdParamsSchema = z
  .object({
    id: z.uuid('Valid department UUID required'),
  })
  .strict();

export const createDepartmentSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(120),
    code: z
      .string()
      .trim()
      .min(1, 'Code is required')
      .max(20)
      .regex(/^[A-Za-z0-9-]+$/, 'Code may only contain letters, numbers and dashes'),
    description: z.string().trim().max(500).optional(),
  })
  .strict();

export const updateDepartmentSchema = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    code: z
      .string()
      .trim()
      .min(1)
      .max(20)
      .regex(/^[A-Za-z0-9-]+$/, 'Code may only contain letters, numbers and dashes')
      .optional(),
    description: z.string().trim().max(500).nullable().optional(),
  })
  .strict();

export const departmentStatusSchema = z
  .object({
    isActive: z.boolean({ required_error: 'isActive is required' }),
  })
  .strict();

export default {
  listDepartmentsQuerySchema,
  departmentIdParamsSchema,
  createDepartmentSchema,
  updateDepartmentSchema,
  departmentStatusSchema,
};