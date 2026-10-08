import { z } from 'zod';

/**
 * HOD Profile request schemas (Zod strict).
 *
 * HodProfile links a HOD user to a department, establishing the
 * department-ownership relationship required for HOD authorization.
 */

const uuid = z.uuid('Valid UUID required');

const pageField = z.coerce.number().int().min(1).default(1);
const limitField = z.coerce.number().int().min(1).max(100).default(20);
const sortOrderField = z.enum(['asc', 'desc']).default('desc');

export const hodProfileIdParamsSchema = z.object({ id: uuid }).strict();

export const listHodProfilesQuerySchema = z
  .object({
    departmentId: uuid.optional(),
    isActive: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    search: z.string().trim().max(100).optional(),
    page: pageField,
    limit: limitField,
    sortBy: z.enum(['createdAt', 'firstName', 'lastName']).default('createdAt'),
    sortOrder: sortOrderField,
  })
  .strict();

export const createHodProfileSchema = z
  .object({
    firstName: z.string().trim().min(1, 'firstName is required').max(100),
    lastName: z.string().trim().min(1, 'lastName is required').max(100),
    email: z.email('Invalid email address').max(255),
    departmentId: uuid,
    // Backward compatibility: accept but ignore temporaryPassword from old forms
    temporaryPassword: z.string().optional(),
  })
  .strict();

export const updateHodProfileSchema = z
  .object({
    departmentId: uuid.optional(),
    firstName:    z.string().trim().min(1).max(100).optional(),
    lastName:     z.string().trim().min(1).max(100).optional(),
    email:        z.email('Invalid email address').max(255).optional(),
  })
  .strict();

export const updateHodProfileStatusSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict();

export default {
  hodProfileIdParamsSchema,
  listHodProfilesQuerySchema,
  createHodProfileSchema,
  updateHodProfileSchema,
  updateHodProfileStatusSchema,
};
