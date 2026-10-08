import { z } from 'zod';

const uuid = z.string().uuid('Valid UUID required');
const pageField = z.coerce.number().int().min(1).default(1);
const limitField = z.coerce.number().int().min(1).max(100).default(20);
const sortOrderField = z.enum(['asc', 'desc']).default('desc');
const attendanceStatusEnum = z.enum(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED']);

export const attendanceIdParamsSchema = z.object({ id: uuid }).strict();

export const listAttendanceQuerySchema = z
  .object({
    placementId: uuid.optional(),
    status: attendanceStatusEnum.optional(),
    dateFrom: z.string().date().optional(),
    dateTo: z.string().date().optional(),
    studentName: z.string().trim().max(100).optional(),
    departmentId: uuid.optional(),
    organizationId: uuid.optional(),
    page: pageField,
    limit: limitField,
    sortBy: z.enum(['attendanceDate', 'status', 'createdAt']).default('attendanceDate'),
    sortOrder: sortOrderField,
  })
  .strict();

export const createAttendanceSchema = z
  .object({
    placementId: uuid,
    attendanceDate: z.string().date('attendanceDate must be YYYY-MM-DD'),
    status: attendanceStatusEnum,
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

export const updateAttendanceSchema = z
  .object({
    status: attendanceStatusEnum.optional(),
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

export default {
  attendanceIdParamsSchema,
  listAttendanceQuerySchema,
  createAttendanceSchema,
  updateAttendanceSchema,
};
