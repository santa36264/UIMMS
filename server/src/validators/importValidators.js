import { z } from 'zod';

/**
 * Per-row import schemas (Phase 4).
 *
 * Rows are normalized BEFORE schema validation (trimmed strings, mapped
 * department column, academic-level aliases). These schemas then enforce the
 * strict per-field contract. `strict()` rejects stray columns so a typo in a
 * header surfaces as a row error instead of being silently dropped.
 *
 * Note: uniqueness (email / studentId) and department existence are checked in
 * the service within the creation transaction, so row schemas stay pure.
 */

export const studentImportRowSchema = z
  .object({
    firstName: z.string().trim().min(1, 'First name is required').max(100),
    lastName: z.string().trim().min(1, 'Last name is required').max(100),
    email: z.email('Invalid email address').max(255),
    studentId: z.string().trim().min(1, 'Student ID is required').max(30),
    departmentCode: z.string().trim().min(1, 'Department code is required').max(50),
    programName: z.string().trim().min(1, 'Program name is required').max(200),
    academicLevel: z.enum(['YEAR_1', 'YEAR_2', 'YEAR_3', 'YEAR_4', 'YEAR_5']),
    gender: z.enum(['MALE', 'FEMALE', 'OTHER']).or(z.literal('')).optional(),
    phone: z.string().trim().max(30).optional(),
  })
  .strict();

export const staffImportRowSchema = z
  .object({
    firstName: z.string().trim().min(1, 'First name is required').max(100),
    lastName: z.string().trim().min(1, 'Last name is required').max(100),
    email: z.email('Invalid email address').max(255),
    departmentCode: z.string().trim().min(1, 'Department code is required').max(50),
    specialization: z.string().trim().max(200).optional(),
  })
  .strict();

export default { studentImportRowSchema, staffImportRowSchema };