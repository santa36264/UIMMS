import { z } from 'zod';

const uuid = z.string().uuid('Valid UUID required');

const boolString = z
  .enum(['true', 'false'])
  .transform((v) => v === 'true')
  .optional();

const pageField  = z.coerce.number().int().min(1).default(1);
const limitField = z.coerce.number().int().min(1).max(100).default(20);

export const academicSupervisorIdParamsSchema = z.object({ id: uuid }).strict();

export const listAcademicSupervisorsQuerySchema = z.object({
  search:       z.string().trim().max(100).optional(),
  departmentId: uuid.optional(),
  isActive:     boolString,
  page:         pageField,
  limit:        limitField,
}).strict();

export const createAcademicSupervisorSchema = z.object({
  firstName:         z.string().trim().min(1, 'First name is required').max(100),
  lastName:          z.string().trim().min(1, 'Last name is required').max(100),
  email:             z.string().email('Invalid email address').max(255),
  phone:             z.string().trim().max(30).optional(),
  // Backward compatibility: accept but ignore temporaryPassword from old forms
  temporaryPassword: z.string().optional(),
  specialization:    z.string().trim().max(200).optional(),
  // Only accepted from COORDINATOR; for HOD this is ignored (dept forced server-side)
  departmentId:      uuid.optional(),
}).strict();

export const updateAcademicSupervisorSchema = z.object({
  firstName:      z.string().trim().min(1).max(100).optional(),
  lastName:       z.string().trim().min(1).max(100).optional(),
  email:          z.string().email('Invalid email address').max(255).optional(),
  phone:          z.string().trim().max(30).nullable().optional(),
  specialization: z.string().trim().max(200).nullable().optional(),
}).strict();

export const academicSupervisorStatusSchema = z.object({
  isActive: z.boolean(),
}).strict();
