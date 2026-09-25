import { z } from 'zod';

const uuid = z.string().uuid('Valid UUID required');
const pageField = z.coerce.number().int().min(1).default(1);
const limitField = z.coerce.number().int().min(1).max(100).default(20);
const sortOrderField = z.enum(['asc', 'desc']).default('desc');

export const reportIdParamsSchema = z.object({ id: uuid }).strict();

export const listReportsQuerySchema = z
  .object({
    placementId: uuid.optional(),
    status: z.enum(['DRAFT', 'SUBMITTED', 'COMPANY_REVIEW', 'APPROVED', 'RETURNED']).optional(),
    weekNumber: z.coerce.number().int().min(1).optional(),
    periodId: uuid.optional(),
    departmentId: uuid.optional(),
    organizationId: uuid.optional(),
    season: z.string().trim().optional(),
    page: pageField,
    limit: limitField,
    sortBy: z.enum(['weekNumber', 'weekStartDate', 'status', 'submittedAt', 'createdAt']).default('weekNumber'),
    sortOrder: sortOrderField,
  })
  .strict();

export const createReportSchema = z
  .object({
    placementId: uuid,
    weekNumber: z.number().int().min(1, 'weekNumber must be >= 1'),
    weekStartDate: z.string().date('weekStartDate must be YYYY-MM-DD'),
    weekEndDate: z.string().date('weekEndDate must be YYYY-MM-DD'),
    summary: z.string().trim().min(1, 'summary is required').max(10000),
    learningOutcomes: z.string().trim().max(5000).optional(),
    challenges: z.string().trim().max(5000).optional(),
    studentReflection: z.string().trim().max(5000).optional(),
  })
  .strict()
  .refine((d) => new Date(d.weekEndDate) >= new Date(d.weekStartDate), {
    message: 'weekEndDate must be on or after weekStartDate',
    path: ['weekEndDate'],
  });

export const updateReportSchema = z
  .object({
    weekStartDate: z.string().date().optional(),
    weekEndDate: z.string().date().optional(),
    summary: z.string().trim().min(1).max(10000).optional(),
    learningOutcomes: z.string().trim().max(5000).optional(),
    challenges: z.string().trim().max(5000).optional(),
    studentReflection: z.string().trim().max(5000).optional(),
  })
  .strict();

export const returnReportSchema = z
  .object({
    reason: z.string().trim().min(1, 'reason is required').max(2000),
  })
  .strict();

export default {
  reportIdParamsSchema,
  listReportsQuerySchema,
  createReportSchema,
  updateReportSchema,
  returnReportSchema,
};
