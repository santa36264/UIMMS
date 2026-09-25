import { z } from 'zod';

/**
 * Placement request schemas (Zod). `strict()` rejects unknown fields.
 *
 * Security: the student identity is NEVER accepted from the body — the server
 * derives `studentId` from the authenticated user + StudentProfile. The create
 * body accepts exactly one source for the organization: a student-found
 * `organizationId` OR an opportunity-based `opportunityId` (never both).
 */

const uuid = z.uuid('Valid UUID required');

const pageField = z.coerce.number().int().min(1).default(1);
const limitField = z.coerce.number().int().min(1).max(100).default(20);
const sortOrderField = z.enum(['asc', 'desc']).default('desc');

export const placementRequestIdParamsSchema = z.object({ id: uuid }).strict();

export const createPlacementRequestSchema = z
  .object({
    academicYearId: uuid,
    // departmentId is now optional — server always derives it from the student's
    // own profile. Any client-supplied value is ignored server-side.
    departmentId: uuid.optional(),
    reason: z.string().trim().max(2000).optional(),
    organizationId: uuid.optional(),
    opportunityId: uuid.optional(),
  })
  .strict()
  .refine((v) => Boolean(v.organizationId) !== Boolean(v.opportunityId), {
    message: 'Provide exactly one of organizationId or opportunityId',
    path: ['organizationId'],
  });

export const updatePlacementRequestSchema = z
  .object({
    academicYearId: uuid.optional(),
    departmentId: uuid.optional(),
    reason: z.string().trim().max(2000).optional(),
    organizationId: uuid.optional(),
    opportunityId: uuid.optional(),
  })
  .strict()
  .refine((v) => !(v.organizationId && v.opportunityId), {
    message: 'Provide organizationId OR opportunityId, not both',
    path: ['organizationId'],
  });

export const listPlacementRequestsQuerySchema = z
  .object({
    status: z.enum(['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CANCELLED']).optional(),
    academicYearId: uuid.optional(),
    organizationId: uuid.optional(),
    departmentId: uuid.optional(),
    studentId: uuid.optional(),
    search: z.string().trim().max(200).optional(),
    page: pageField,
    limit: limitField,
    sortBy: z.enum(['createdAt', 'status', 'submittedAt']).default('createdAt'),
    sortOrder: sortOrderField,
  })
  .strict();

export const submitPlacementRequestSchema = z.object({}).strict();
export const startReviewPlacementRequestSchema = z.object({}).strict();
export const approvePlacementRequestSchema = z.object({}).strict();

export const cancelPlacementRequestSchema = z
  .object({
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const rejectPlacementRequestSchema = z
  .object({
    rejectionReason: z.string().trim().min(1, 'rejectionReason is required').max(2000),
  })
  .strict();

export default {
  placementRequestIdParamsSchema,
  createPlacementRequestSchema,
  updatePlacementRequestSchema,
  listPlacementRequestsQuerySchema,
  submitPlacementRequestSchema,
  startReviewPlacementRequestSchema,
  approvePlacementRequestSchema,
  cancelPlacementRequestSchema,
  rejectPlacementRequestSchema,
};