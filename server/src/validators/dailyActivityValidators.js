import { z } from 'zod';

const uuid = z.string().uuid('Valid UUID required');
const pageField = z.coerce.number().int().min(1).default(1);
const limitField = z.coerce.number().int().min(1).max(100).default(20);
const sortOrderField = z.enum(['asc', 'desc']).default('desc');

export const activityIdParamsSchema = z.object({ id: uuid }).strict();

export const listActivitiesQuerySchema = z
  .object({
    placementId: uuid.optional(),
    status: z.enum(['DRAFT', 'SUBMITTED', 'REVIEWED', 'APPROVED', 'REJECTED']).optional(),
    weekNumber: z.coerce.number().int().min(1).optional(),
    periodId: uuid.optional(),
    departmentId: uuid.optional(),
    organizationId: uuid.optional(),
    season: z.string().trim().optional(),
    isOverdue: z.enum(['true', 'false']).optional(),
    dateFrom: z.string().date().optional(),
    dateTo: z.string().date().optional(),
    page: pageField,
    limit: limitField,
    sortBy: z.enum(['activityDate', 'weekNumber', 'status', 'createdAt']).default('activityDate'),
    sortOrder: sortOrderField,
  })
  .strict();

export const createActivitySchema = z
  .object({
    placementId: uuid,
    activityDate: z.string().date('activityDate must be a valid date (YYYY-MM-DD)'),
    weekNumber: z.number().int().min(1, 'weekNumber must be a positive integer'),
    activities: z.string().trim().min(1, 'activities is required').max(10000),
    skillsCompetencies: z.string().trim().max(5000).optional(),
    challenges: z.string().trim().max(5000).optional(),
    studentReflection: z.string().trim().max(5000).optional(),
  })
  .strict();

export const updateActivitySchema = z
  .object({
    activityDate: z.string().date().optional(),
    weekNumber: z.number().int().min(1).optional(),
    activities: z.string().trim().min(1).max(10000).optional(),
    skillsCompetencies: z.string().trim().max(5000).optional(),
    challenges: z.string().trim().max(5000).optional(),
    studentReflection: z.string().trim().max(5000).optional(),
  })
  .strict();

export default {
  activityIdParamsSchema,
  listActivitiesQuerySchema,
  createActivitySchema,
  updateActivitySchema,
};
