import { z } from 'zod';

/**
 * Internship Opportunity request schemas (Zod).
 * `strict()` rejects unknown fields (mass-assignment prevention).
 */

const uuid = z.uuid('Valid UUID required');

export const opportunityIdParamsSchema = z.object({ id: uuid }).strict();

export const listOpportunitiesQuerySchema = z
  .object({
    search: z.string().trim().max(200).optional(),
    organizationId: uuid.optional(),
    departmentId: uuid.optional(),
    status: z.enum(['OPEN', 'CLOSED'], 'Invalid opportunity status').optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sortBy: z.enum(['createdAt', 'title', 'applicationDeadline']).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict();

const dateTimeField = z.coerce.date();

export const createOpportunitySchema = z
  .object({
    organizationId: uuid,
    title: z.string().trim().min(1, 'title is required').max(200),
    description: z.string().trim().max(5000).nullable().optional(),
    departmentId: uuid.nullable().optional(),
    availableSlots: z.coerce.number().int().min(1).default(1),
    startDate: dateTimeField,
    endDate: dateTimeField,
    applicationDeadline: dateTimeField.nullable().optional(),
    status: z.enum(['OPEN', 'CLOSED']).default('OPEN'),
  })
  .strict()
  .refine((v) => v.endDate > v.startDate, { message: 'endDate must be after startDate' });

export const updateOpportunitySchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(5000).nullable().optional(),
    departmentId: uuid.nullable().optional(),
    availableSlots: z.coerce.number().int().min(1).optional(),
    startDate: dateTimeField.optional(),
    endDate: dateTimeField.optional(),
    applicationDeadline: dateTimeField.nullable().optional(),
    status: z.enum(['OPEN', 'CLOSED']).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'No update fields provided' })
  .refine((v) => !(v.startDate && v.endDate) || v.endDate > v.startDate, {
    message: 'endDate must be after startDate',
  });

export default {
  opportunityIdParamsSchema,
  listOpportunitiesQuerySchema,
  createOpportunitySchema,
  updateOpportunitySchema,
};