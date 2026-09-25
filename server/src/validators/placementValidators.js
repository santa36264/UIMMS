import { z } from 'zod';

/**
 * Placement schemas (Zod v4). `strict()` rejects unknown fields.
 *
 * Security: studentId, organizationId, status, placementSource, createdBy,
 * approvedAt, completedAt, and timestamps are server-controlled — never
 * accepted from the request body on create.
 */

const uuid = z.string().uuid('Valid UUID required');

const pageField = z.coerce.number().int().min(1).default(1);
const limitField = z.coerce.number().int().min(1).max(100).default(20);
const sortOrderField = z.enum(['asc', 'desc']).default('desc');

const PLACEMENT_STATUSES = [
  'DRAFT', 'REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'LETTER_GENERATED',
  'COMPANY_ACCEPTED', 'ACTIVE', 'COMPLETED', 'REJECTED', 'CANCELLED',
  'TRANSFERRED', 'WITHDRAWN', 'FAILED',
];

// ============================================================
// PATH PARAMS
// ============================================================

export const placementIdParamsSchema = z.object({ id: uuid }).strict();

// ============================================================
// LIST QUERY
// ============================================================

export const listPlacementsQuerySchema = z
  .object({
    studentId: uuid.optional(),
    academicYearId: uuid.optional(),
    semesterId: uuid.optional(),
    departmentId: uuid.optional(),
    organizationId: uuid.optional(),
    companySupervisorId: uuid.optional(),
    status: z.enum(PLACEMENT_STATUSES).optional(),
    statuses: z
      .preprocess((value) => {
        if (typeof value !== 'string' || !value.trim()) return undefined;
        return value
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
      }, z.array(z.enum(PLACEMENT_STATUSES)).max(PLACEMENT_STATUSES.length).optional()),
    placementSource: z.enum(['OPPORTUNITY', 'STUDENT_FOUND']).optional(),
    dateFrom: z.string().optional(),
    dateTo: z.string().optional(),
    search: z.string().trim().max(200).optional(),
    page: pageField,
    limit: limitField,
    sortBy: z.enum([
      'startDate', 'expectedEndDate', 'status', 'createdAt',
    ]).default('createdAt'),
    sortOrder: sortOrderField,
  })
  .strict();

// ============================================================
// CREATE (direct — coordinator supplies explicit references)
// ============================================================

export const createPlacementSchema = z
  .object({
    studentId: uuid,
    organizationId: uuid,
    academicYearId: uuid,
    semesterId: uuid.optional(),
    departmentId: uuid,
    companySupervisorId: uuid.optional(),
    opportunityId: uuid.optional(),
    startDate: z.string().datetime().or(z.string().date()),
    expectedEndDate: z.string().datetime().or(z.string().date()),
  })
  .strict();

// ============================================================
// CREATE FROM REQUEST (coordinator converts an approved request)
// ============================================================

export const createPlacementFromRequestSchema = z
  .object({
    placementRequestId: uuid,
    startDate: z.string().datetime().or(z.string().date()).optional(),
    expectedEndDate: z.string().datetime().or(z.string().date()).optional(),
  })
  .strict();

// ============================================================
// UPDATE (non-status placement fields)
// ============================================================

export const updatePlacementSchema = z
  .object({
    semesterId: uuid.optional(),
    companySupervisorId: uuid.optional(),
    startDate: z.string().datetime().or(z.string().date()).optional(),
    expectedEndDate: z.string().datetime().or(z.string().date()).optional(),
  })
  .strict();

// ============================================================
// STATUS TRANSITION
// ============================================================

export const transitionPlacementStatusSchema = z
  .object({
    status: z.enum([
      'REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'LETTER_GENERATED',
      'COMPANY_ACCEPTED', 'ACTIVE', 'COMPLETED', 'REJECTED', 'CANCELLED',
      'TRANSFERRED', 'WITHDRAWN', 'FAILED',
    ]),
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export default {
  placementIdParamsSchema,
  listPlacementsQuerySchema,
  createPlacementSchema,
  createPlacementFromRequestSchema,
  updatePlacementSchema,
  transitionPlacementStatusSchema,
};
