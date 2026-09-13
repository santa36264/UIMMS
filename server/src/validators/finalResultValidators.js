import { z } from 'zod';

const uuid = z.string().uuid('Valid UUID required');
const pageField = z.coerce.number().int().min(1).default(1);
const limitField = z.coerce.number().int().min(1).max(100).default(20);
const sortOrderField = z.enum(['asc', 'desc']).default('desc');

// ── Params ──────────────────────────────────────────────────────────────────

export const finalResultIdParamsSchema = z
  .object({ id: uuid })
  .strict();

export const placementParamsSchema = z
  .object({ id: uuid })
  .strict();

// ── List final results ──────────────────────────────────────────────────────

export const listFinalResultsQuerySchema = z
  .object({
    status: z.enum(['DRAFT', 'CALCULATED', 'APPROVED', 'PUBLISHED']).optional(),
    page: pageField,
    limit: limitField,
    sortBy: z.enum(['createdAt', 'updatedAt', 'calculatedAt', 'finalScore', 'status']).default('updatedAt'),
    sortOrder: sortOrderField,
  })
  .strict();

// ── Calculate (no body) ──────────────────────────────────────────────────────
// Strict empty object: ANY client-supplied field (finalScore, grade, weights,
// studentId, placementId, approval user, ...) is rejected as mass assignment.
export const emptyBodySchema = z.object({}).strict();