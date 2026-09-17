import { z } from 'zod';

/**
 * Acceptance schemas (Zod v4). `strict()` rejects unknown fields.
 *
 * Student/company-supervisor submits acceptance information.
 * Coordinator reviews/verifies/rejects.
 */

const uuid = z.string().uuid('Valid UUID required');

const pageField = z.coerce.number().int().min(1).default(1);
const limitField = z.coerce.number().int().min(1).max(100).default(20);
const sortOrderField = z.enum(['asc', 'desc']).default('desc');

// ============================================================
// PATH PARAMS
// ============================================================

export const placementIdParamsSchema = z.object({ id: uuid }).strict();

// ============================================================
// SUBMIT ACCEPTANCE (student / company-supervisor)
// ============================================================

export const submitAcceptanceSchema = z
  .object({
    fileName: z.string().trim().min(1, 'File name is required').max(255),
    mimeType: z.string().trim().min(1, 'MIME type is required').max(100),
    fileSize: z.number().int().min(0).optional(),
    // filePath is intentionally excluded — it is set server-side only ('pending-upload' placeholder).
  })
  .strict();

// ============================================================
// RESUBMIT AFTER REJECTION
// ============================================================

export const resubmitAcceptanceSchema = z
  .object({
    fileName: z.string().trim().min(1, 'File name is required').max(255),
    mimeType: z.string().trim().min(1, 'MIME type is required').max(100),
    fileSize: z.number().int().min(0).optional(),
    // filePath is intentionally excluded — it is set server-side only ('pending-upload' placeholder).
  })
  .strict();

// ============================================================
// REJECT ACCEPTANCE
// ============================================================

export const rejectAcceptanceSchema = z
  .object({
    rejectionReason: z.string().trim().min(1, 'Rejection reason is required').max(2000),
  })
  .strict();

// ============================================================
// REVIEW / VERIFY / ACTIVATE (no body required)
// ============================================================

export const emptyBodySchema = z.object({}).strict();

// ============================================================
// LIST ACCEPTANCE SUBMISSIONS (coordinator)
// ============================================================

export const listAcceptancesQuerySchema = z
  .object({
    status: z.enum(['UPLOADED', 'PENDING_REVIEW', 'VERIFIED', 'REJECTED']).optional(),
    placementStatus: z.enum([
      'DRAFT', 'REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'LETTER_GENERATED',
      'COMPANY_ACCEPTED', 'ACTIVE', 'COMPLETED', 'REJECTED', 'CANCELLED',
      'TRANSFERRED', 'WITHDRAWN', 'FAILED',
    ]).optional(),
    organizationId: uuid.optional(),
    studentId: uuid.optional(),
    page: pageField,
    limit: limitField,
    sortBy: z.enum(['createdAt', 'status', 'uploadedAt']).default('createdAt'),
    sortOrder: sortOrderField,
  })
  .strict();

export default {
  placementIdParamsSchema,
  submitAcceptanceSchema,
  resubmitAcceptanceSchema,
  rejectAcceptanceSchema,
  emptyBodySchema,
  listAcceptancesQuerySchema,
};
