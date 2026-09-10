import { z } from 'zod';

const uuid = z.string().uuid('Valid UUID required');
const pageField = z.coerce.number().int().min(1).default(1);
const limitField = z.coerce.number().int().min(1).max(100).default(20);
const sortOrderField = z.enum(['asc', 'desc']).default('desc');
const visitTypeEnum = z.enum(['PHYSICAL', 'PHONE', 'ONLINE', 'OTHER']);

export const visitIdParamsSchema = z.object({ id: uuid }).strict();

export const listVisitsQuerySchema = z
  .object({
    placementId: uuid.optional(),
    visitType: visitTypeEnum.optional(),
    dateFrom: z.string().date().optional(),
    dateTo: z.string().date().optional(),
    page: pageField,
    limit: limitField,
    sortBy: z.enum(['visitDate', 'createdAt']).default('visitDate'),
    sortOrder: sortOrderField,
  })
  .strict();

export const createVisitSchema = z
  .object({
    placementId: uuid,
    visitDate: z.string().date('visitDate must be YYYY-MM-DD'),
    visitType: visitTypeEnum,
    location: z.string().trim().max(255).optional(),
    summary: z.string().trim().max(5000).optional(),
    findings: z.string().trim().max(5000).optional(),
    recommendations: z.string().trim().max(5000).optional(),
    studentPresent: z.boolean().optional(),
    companySupervisorPresent: z.boolean().optional(),
  })
  .strict();

export const updateVisitSchema = z
  .object({
    visitDate: z.string().date().optional(),
    visitType: visitTypeEnum.optional(),
    location: z.string().trim().max(255).optional(),
    summary: z.string().trim().max(5000).optional(),
    findings: z.string().trim().max(5000).optional(),
    recommendations: z.string().trim().max(5000).optional(),
    studentPresent: z.boolean().optional(),
    companySupervisorPresent: z.boolean().optional(),
  })
  .strict();

export default { visitIdParamsSchema, listVisitsQuerySchema, createVisitSchema, updateVisitSchema };
