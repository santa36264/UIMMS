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

// Multipart: the actual file is uploaded via multer; these optional text
// overrides are validated (multer parses them into req.body). filePath is
// intentionally excluded — it is always set server-side from the stored file.
export const submitAcceptanceSchema = z
  .object({
    fileName: z.string().trim().min(1, 'File name must not be empty').max(255).optional(),
    mimeType: z.string().trim().min(1, 'MIME type must not be empty').max(100).optional(),
    fileSize: z.coerce.number().int().min(0).optional(),
  })
  .strict();

// ============================================================
// RESUBMIT AFTER REJECTION
// ============================================================

export const resubmitAcceptanceSchema = z
  .object({
    fileName: z.string().trim().min(1, 'File name must not be empty').max(255).optional(),
    mimeType: z.string().trim().min(1, 'MIME type must not be empty').max(100).optional(),
    fileSize: z.coerce.number().int().min(0).optional(),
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
