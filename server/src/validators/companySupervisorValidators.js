import { z } from 'zod';

/**
 * Company supervisor request schemas (Zod). `strict()` rejects unknown fields.
 */

const uuid = z.uuid('Valid UUID required');

const boolString = z
  .enum(['true', 'false'], 'isActive must be true or false')
  .transform((v) => v === 'true')
  .optional();

const pageField = z.coerce.number().int().min(1).default(1);
const limitField = z.coerce.number().int().min(1).max(100).default(20);
const sortOrderField = z.enum(['asc', 'desc']).default('desc');

export const companySupervisorIdParamsSchema = z.object({ id: uuid }).strict();

export const listCompanySupervisorsQuerySchema = z
  .object({
    organizationId: uuid.optional(),
    isActive: boolString,
    search: z.string().trim().max(100).optional(),
    page: pageField,
    limit: limitField,
    sortBy: z.enum(['createdAt', 'firstName', 'lastName']).default('createdAt'),
    sortOrder: sortOrderField,
  })
  .strict();

export const createCompanySupervisorSchema = z
  .object({
    firstName: z.string().trim().min(1, 'firstName is required').max(100),
    lastName: z.string().trim().min(1, 'lastName is required').max(100),
    email: z.email('Invalid email address').max(255),
    organizationId: uuid,
    jobTitle: z.string().trim().max(100).optional(),
    isPrimary: z.boolean().optional(),
    // Backward compatibility: accept but ignore temporaryPassword from old forms
    temporaryPassword: z.string().optional(),
  })
  .strict();

export const updateCompanySupervisorSchema = z
  .object({
    jobTitle: z.string().trim().max(100).optional(),
    isPrimary: z.boolean().optional(),
    organizationId: uuid.optional(),
  })
  .strict();

export const updateCompanySupervisorStatusSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict();

export const myStudentsQuerySchema = z
  .object({
    departmentId: uuid.optional(),
    academicYearId: uuid.optional(),
    page: pageField,
    limit: limitField,
    sortBy: z.enum(['lastName', 'firstName', 'createdAt']).default('createdAt'),
    sortOrder: sortOrderField,
  })
  .strict();

export const myPlacementsQuerySchema = z
  .object({
    academicYearId: uuid.optional(),
    status: z.string().trim().max(30).optional(),
    search: z.string().trim().max(200).optional(),
    page: pageField,
    limit: limitField,
    sortBy: z.enum(['startDate', 'expectedEndDate', 'createdAt', 'status']).default('createdAt'),
    sortOrder: sortOrderField,
  })
  .strict();

export default {
  companySupervisorIdParamsSchema,
  listCompanySupervisorsQuerySchema,
  createCompanySupervisorSchema,
  updateCompanySupervisorSchema,
  updateCompanySupervisorStatusSchema,
  myStudentsQuerySchema,
  myPlacementsQuerySchema,
};