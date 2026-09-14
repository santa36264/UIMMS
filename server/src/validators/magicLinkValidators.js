import { z } from 'zod';

/**
 * Magic-link company evaluation schemas (Zod).
 * `strict()` rejects unknown fields (mass-assignment prevention).
 */

const uuid = z.uuid('Valid UUID required');

export const placementIdParamsSchema = z.object({ id: uuid }).strict();

export const tokenParamsSchema = z
  .object({
    token: z.string().trim().min(8, 'Invalid token').max(200),
  })
  .strict();

export const submitMagicLinkEvaluationSchema = z
  .object({
    evaluationTemplateId: uuid,
    scores: z
      .array(
        z
          .object({
            criterionId: uuid,
            score: z.coerce.number().min(0),
            comment: z.string().trim().max(1000).nullable().optional(),
          })
          .strict()
      )
      .min(1, 'At least one score is required'),
    comments: z.string().trim().max(2000).nullable().optional(),
  })
  .strict();

export default {
  placementIdParamsSchema,
  tokenParamsSchema,
  submitMagicLinkEvaluationSchema,
};