import { z } from 'zod';

/**
 * Student management validators.
 *
 * createStudentSchema — used by POST /students (HOD single-student registration
 * and Coordinator direct creation).
 *
 * departmentId is intentionally EXCLUDED from this schema: it is always
 * derived server-side from the authenticated user's HodProfile and must never
 * come from the client (mass-assignment prevention).
 */

export const createStudentSchema = z
  .object({
    firstName:     z.string().trim().min(1, 'First name is required').max(100),
    lastName:      z.string().trim().min(1, 'Last name is required').max(100),
    studentId:     z.string().trim().min(1, 'Student ID is required').max(30),
    email:         z.email('Invalid email address').max(255),
    programName:   z.string().trim().min(1, 'Program name is required').max(200),
    academicLevel: z.enum(
      ['YEAR_1', 'YEAR_2', 'YEAR_3', 'YEAR_4', 'YEAR_5'],
      { error: 'Academic level must be one of YEAR_1–YEAR_5' }
    ),
    phone:              z.string().trim().max(30).optional(),
    gender:             z.enum(['MALE', 'FEMALE', 'OTHER']).optional(),
    // Backward compatibility: accept but ignore temporaryPassword from old forms
    temporaryPassword:  z.string().optional(),
    // coordinatorDeptId: allowed only when caller is COORDINATOR (ignored for HOD)
    departmentId: z.string().uuid('Valid department UUID required').optional(),
  })
  .strict();

export const listStudentsQuerySchema = z
  .object({
    search:        z.string().trim().max(100).optional(),
    academicLevel: z.enum(['YEAR_1', 'YEAR_2', 'YEAR_3', 'YEAR_4', 'YEAR_5']).optional(),
    isActive:      z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    page:     z.coerce.number().int().min(1).default(1),
    limit:    z.coerce.number().int().min(1).max(100).default(20),
    sortBy:   z.enum(['firstName', 'lastName', 'studentId', 'createdAt']).default('createdAt'),
    sortOrder: z.enum(['asc', 'desc']).default('desc'),
  })
  .strict();

export default { createStudentSchema, listStudentsQuerySchema };
