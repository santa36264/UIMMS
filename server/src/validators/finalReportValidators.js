import { z } from 'zod';

/**
 * Final Report request schemas (Zod).
 * `strict()` rejects unknown fields (mass-assignment prevention).
 */

const uuid = z.uuid('Valid UUID required');

export const placementIdParamsSchema = z.object({ id: uuid }).strict();

export const finalReportIdParamsSchema = z.object({ id: uuid }).strict();

export const submitFinalReportSchema = z
  .object({
    documentId: z.uuid('Valid document id required'),
    comments: z.string().trim().max(2000).optional(),
  })
  .strict();

export const updateFinalReportSchema = z
  .object({
    documentId: z.uuid('Valid document id required').optional(),
    status: z
      .enum(['DRAFT', 'UNDER_REVIEW', 'APPROVED', 'REVISION_REQUIRED', 'REJECTED'], 'Invalid review status')
      .optional(),
    comments: z.string().trim().max(2000).nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'No update fields provided' });

export default {
  placementIdParamsSchema,
  finalReportIdParamsSchema,
  submitFinalReportSchema,
  updateFinalReportSchema,
};