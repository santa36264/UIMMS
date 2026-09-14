import { z } from 'zod';

/**
 * Audit log query schemas (Zod). `strict()` rejects unknown params.
 */

export const listAuditLogsQuerySchema = z
  .object({
    userId: z.uuid('Valid UUID required').optional(),
    action: z.string().trim().max(80).optional(),
    entityType: z.string().trim().max(50).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict();

export const exportAuditLogsQuerySchema = z
  .object({
    userId: z.uuid('Valid UUID required').optional(),
    action: z.string().trim().max(80).optional(),
    entityType: z.string().trim().max(50).optional(),
  })
  .strict();

export default { listAuditLogsQuerySchema, exportAuditLogsQuerySchema };