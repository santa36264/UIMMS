import { z } from 'zod';

/**
 * Academic Supervisor Assignment schemas (Zod v4). `strict()` rejects unknown fields.
 *
 * Security: status, assignedByUserId, assignedAt, approvedByUserId and
 * approvedAt are server-controlled — never accepted from the request body.
 */

const uuid = z.string().uuid('Valid UUID required');

const pageField = z.coerce.number().int().min(1).default(1);
const limitField = z.coerce.number().int().min(1).max(100).default(20);
const sortOrderField = z.enum(['asc', 'desc']).default('desc');

// ============================================================
// PATH PARAMS
// ============================================================

export const supervisorAssignmentIdParamsSchema = z.object({ id: uuid }).strict();
export const placementIdParamsSchema = z.object({ id: uuid }).strict();

// ============================================================
// LIST QUERY
// ============================================================

export const listAssignmentsQuerySchema = z
  .object({
    placementId: uuid.optional(),
    academicSupervisorId: uuid.optional(),
    studentId: uuid.optional(),
    academicYearId: uuid.optional(),
    departmentId: uuid.optional(),
    status: z.enum(['PROPOSED', 'APPROVED', 'REJECTED', 'CANCELLED']).optional(),
    page: pageField,
    limit: limitField,
    sortBy: z.enum(['status', 'assignedAt', 'approvedAt', 'createdAt'])
      .default('createdAt'),
    sortOrder: sortOrderField,
  })
  .strict();

// ============================================================
// ELIGIBLE SUPERVISORS QUERY
// ============================================================

export const eligibleSupervisorsQuerySchema = z
  .object({
    departmentId: uuid.optional(),
    academicYearId: uuid.optional(),
    search: z.string().trim().max(200).optional(),
    page: pageField,
    limit: limitField,
    sortBy: z.enum(['name', 'email', 'currentLoad', 'createdAt']).default('name'),
    sortOrder: sortOrderField,
  })
  .strict();

// ============================================================
// WORKLOAD QUERY
// ============================================================

export const workloadQuerySchema = z
  .object({
    academicSupervisorId: uuid.optional(),
    academicYearId: uuid.optional(),
  })
  .strict();

// ============================================================
// PROPOSE / REASSIGN
// ============================================================

export const proposeAssignmentSchema = z
  .object({
    placementId: uuid,
    academicSupervisorId: uuid,
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

export const reassignAssignmentSchema = z
  .object({
    academicSupervisorId: uuid,
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

// ============================================================
// HOD REVIEW ACTIONS
// ============================================================

export const approveAssignmentSchema = z.object({}).strict();

export const rejectAssignmentSchema = z
  .object({
    reason: z.string().trim().min(1, 'Rejection reason is required').max(2000),
  })
  .strict();

export const adjustAssignmentSchema = z
  .object({
    academicSupervisorId: uuid,
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const assignmentNotesSchema = z
  .object({
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

export default {
  supervisorAssignmentIdParamsSchema,
  placementIdParamsSchema,
  listAssignmentsQuerySchema,
  eligibleSupervisorsQuerySchema,
  workloadQuerySchema,
  proposeAssignmentSchema,
  reassignAssignmentSchema,
  approveAssignmentSchema,
  rejectAssignmentSchema,
  adjustAssignmentSchema,
  assignmentNotesSchema,
};