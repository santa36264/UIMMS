import { z } from 'zod';

const uuid = z.string().uuid('Valid UUID required');
const pageField = z.coerce.number().int().min(1).default(1);
const limitField = z.coerce.number().int().min(1).max(100).default(20);
const sortOrderField = z.enum(['asc', 'desc']).default('desc');

// ── Params ──────────────────────────────────────────────────────────────────

export const evaluationIdParamsSchema = z
  .object({ id: uuid })
  .strict();

export const templateIdParamsSchema = z
  .object({ id: uuid })
  .strict();

// ── List evaluations ─────────────────────────────────────────────────────────

export const listEvaluationsQuerySchema = z
  .object({
    placementId:    uuid.optional(),
    evaluationType: z.enum(['COMPANY', 'ACADEMIC', 'DEFENSE']).optional(),
    status:         z.enum(['DRAFT', 'SUBMITTED', 'REVIEWED', 'PUBLISHED']).optional(),
    page:           pageField,
    limit:          limitField,
    sortBy:         z.enum(['createdAt', 'submittedAt', 'status', 'totalScore']).default('createdAt'),
    sortOrder:      sortOrderField,
  })
  .strict();

// ── List templates ───────────────────────────────────────────────────────────

export const listTemplatesQuerySchema = z
  .object({
    evaluationType: z.enum(['COMPANY', 'ACADEMIC', 'DEFENSE']).optional(),
    isActive:       z.coerce.boolean().optional(),
    page:           pageField,
    limit:          limitField,
  })
  .strict();

// ── Create evaluation ────────────────────────────────────────────────────────
// Only fields safe for the client to supply.
// evaluatorUserId, companySupervisorId, academicSupervisorId, totalScore,
// submittedAt, status are derived server-side.

export const createEvaluationSchema = z
  .object({
    placementId:           uuid,
    evaluationType:        z.enum(['COMPANY', 'ACADEMIC']),
    evaluationTemplateId:  uuid,
    comments:              z.string().trim().max(5000).optional(),
    // Optional initial scores submitted at creation time.
    scores: z
      .array(
        z.object({
          criterionId: uuid,
          score:       z.number({ invalid_type_error: 'score must be a number' }),
          comment:     z.string().trim().max(2000).optional(),
        })
      )
      .optional(),
  })
  .strict();

// ── Update evaluation (DRAFT only) ───────────────────────────────────────────

export const updateEvaluationSchema = z
  .object({
    comments: z.string().trim().max(5000).optional(),
    scores: z
      .array(
        z.object({
          criterionId: uuid,
          score:       z.number({ invalid_type_error: 'score must be a number' }),
          comment:     z.string().trim().max(2000).optional(),
        })
      )
      .optional(),
  })
  .strict()
  .refine((d) => d.comments !== undefined || (d.scores && d.scores.length > 0), {
    message: 'Provide at least one of comments or scores',
  });

// ── Submit evaluation ────────────────────────────────────────────────────────

export const submitEvaluationSchema = z
  .object({
    comments: z.string().trim().max(5000).optional(),
  })
  .strict();

export default {
  evaluationIdParamsSchema,
  templateIdParamsSchema,
  listEvaluationsQuerySchema,
  listTemplatesQuerySchema,
  createEvaluationSchema,
  updateEvaluationSchema,
  submitEvaluationSchema,
};
