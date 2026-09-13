import { z } from 'zod';

const uuid = z.string().uuid('Valid UUID required');
const pageField = z.coerce.number().int().min(1).default(1);
const limitField = z.coerce.number().int().min(1).max(100).default(20);
const sortOrderField = z.enum(['asc', 'desc']).default('desc');

// ── Params ──────────────────────────────────────────────────────────────────

export const defenseIdParamsSchema = z.object({ id: uuid }).strict();

export const panelMemberIdParamsSchema = z
  .object({ id: uuid, memberId: uuid })
  .strict();

export const scoreIdParamsSchema = z
  .object({ id: uuid, scoreId: uuid })
  .strict();

// ── List defense sessions ───────────────────────────────────────────────────

export const listDefenseSessionsQuerySchema = z
  .object({
    placementId:    uuid.optional(),
    departmentId:   uuid.optional(),
    academicYearId: uuid.optional(),
    status:         z.enum(['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']).optional(),
    dateFrom:       z.string().datetime({ offset: true }).optional(),
    dateTo:         z.string().datetime({ offset: true }).optional(),
    page:           pageField,
    limit:          limitField,
    sortBy:         z.enum(['defenseDate', 'createdAt', 'status']).default('defenseDate'),
    sortOrder:      sortOrderField,
  })
  .strict();

// ── Create defense session ──────────────────────────────────────────────────

export const createDefenseSessionSchema = z
  .object({
    academicYearId: uuid,
    departmentId:   uuid,
    defenseDate:    z.string().datetime({ offset: true }),
    location:       z.string().trim().max(255).optional(),
    maxScore:       z.number().positive('maxScore must be > 0').max(1000).optional(),
  })
  .strict();

// ── Update defense session metadata ─────────────────────────────────────────

export const updateDefenseSessionSchema = z
  .object({
    defenseDate: z.string().datetime({ offset: true }).optional(),
    location:    z.string().trim().max(255).optional(),
    maxScore:    z.number().positive('maxScore must be > 0').max(1000).optional(),
  })
  .strict()
  .refine(
    (d) => d.defenseDate !== undefined || d.location !== undefined || d.maxScore !== undefined,
    { message: 'Provide at least one field to update' },
  );

// ── Add panel member ────────────────────────────────────────────────────────

export const addPanelMemberSchema = z
  .object({
    userId: uuid,
    role:   z.string().trim().min(1).max(50).default('MEMBER'),
  })
  .strict();

// ── Create defense score ────────────────────────────────────────────────────

export const createDefenseScoreSchema = z
  .object({
    placementId: uuid,
    score:       z.number({ invalid_type_error: 'score must be a number' }).finite(),
    comments:    z.string().trim().max(2000).optional(),
  })
  .strict();

// ── Update defense score ────────────────────────────────────────────────────

export const updateDefenseScoreSchema = z
  .object({
    score:    z.number({ invalid_type_error: 'score must be a number' }).finite().optional(),
    comments: z.string().trim().max(2000).optional(),
  })
  .strict()
  .refine((d) => d.score !== undefined || d.comments !== undefined, {
    message: 'Provide at least one of score or comments',
  });

export default {
  defenseIdParamsSchema,
  panelMemberIdParamsSchema,
  scoreIdParamsSchema,
  listDefenseSessionsQuerySchema,
  createDefenseSessionSchema,
  updateDefenseSessionSchema,
  addPanelMemberSchema,
  createDefenseScoreSchema,
  updateDefenseScoreSchema,
};
