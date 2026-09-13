import { z } from 'zod';

const uuid = z.string().uuid('Valid UUID required');
const pageField = z.coerce.number().int().min(1).default(1);
const limitField = z.coerce.number().int().min(1).max(100).default(20);

// ── Params ──────────────────────────────────────────────────────────────────

export const notificationIdParamsSchema = z
  .object({ id: uuid })
  .strict();

// ── List own notifications ──────────────────────────────────────────────────

export const listNotificationsQuerySchema = z
  .object({
    isRead: z.enum(['true', 'false']).optional(),
    type: z.string().trim().min(1).max(50).optional(),
    page: pageField,
    limit: limitField,
  })
  .strict();

// ── Mark-read / read-all ────────────────────────────────────────────────────
// Strict empty object: clients can never set userId, type, title, message or
// any other field. Ownership and read-state transitions are derived
// exclusively from the authenticated token (stage-16 §10/§11/§22).
export const emptyBodySchema = z.object({}).strict();