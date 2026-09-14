import { z } from 'zod';

/**
 * Document request schemas (Zod).
 *
 * URL params are uuid-validated; upload type is an allowlisted enum; review
 * transitions are VERIFIED / REJECTED with an optional rejection reason.
 * `strict()` rejects unknown fields (mass-assignment prevention).
 */

const uuid = z.uuid('Valid UUID required');

export const documentIdParamsSchema = z.object({ id: uuid }).strict();

export const placementIdParamsSchema = z
  .object({ id: uuid })
  .strict();

export const DocumentTypeValues = [
  'ACCEPTANCE_LETTER',
  'HOST_AGREEMENT',
  'LOGBOOK',
  'FINAL_REPORT',
  'COMPANY_EVALUATION',
  'CLEARANCE_FORM',
  'OTHER',
];

// SUPPORT_LETTER is system-generated (via PDF service) and never uploaded.
export const uploadableDocumentTypes = new Set(DocumentTypeValues);

export const listDocumentsQuerySchema = z
  .object({
    type: z.enum(DocumentTypeValues, 'Invalid document type').optional(),
    status: z.enum(['UPLOADED', 'PENDING_REVIEW', 'VERIFIED', 'REJECTED'], 'Invalid document status').optional(),
  })
  .strict();

export const uploadDocumentSchema = z
  .object({
    type: z.enum(DocumentTypeValues, 'Invalid document type'),
    fileName: z.string().trim().max(255).optional(),
  })
  .strict();

export const reviewDocumentSchema = z
  .object({
    status: z.enum(['VERIFIED', 'REJECTED'], 'Status must be VERIFIED or REJECTED'),
    rejectionReason: z.string().trim().max(500).optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.status === 'REJECTED' && !val.rejectionReason?.trim()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['rejectionReason'], message: 'Rejection requires a reason' });
    }
  });

export default {
  documentIdParamsSchema,
  placementIdParamsSchema,
  listDocumentsQuerySchema,
  uploadDocumentSchema,
  reviewDocumentSchema,
};