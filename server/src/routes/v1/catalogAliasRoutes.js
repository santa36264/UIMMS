import { Router } from 'express';
import { z } from 'zod';
import * as catalogController from '../../controllers/catalogController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';

/**
 * Flat catalog alias routes (Stage 05 API contract §11-13).
 *
 * The Stage 05 spec defines these at the top level:
 *   GET /api/v1/departments
 *   GET /api/v1/academic-years
 *   GET /api/v1/semesters
 *
 * The implementation lives in catalogRoutes.js under /catalogs/*.
 * These aliases expose the exact contract paths so both /catalogs/* and
 * the spec paths work identically — same controller, same auth.
 */

const isActiveSchema = z
  .object({
    isActive: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
  })
  .strict();

export const departmentAliasRouter = Router();
departmentAliasRouter.use(authenticateRequest);
departmentAliasRouter.get('/', validate(isActiveSchema, 'query'), catalogController.departments);

export const academicYearAliasRouter = Router();
academicYearAliasRouter.use(authenticateRequest);
academicYearAliasRouter.get('/', validate(isActiveSchema, 'query'), catalogController.academicYears);

export const semesterAliasRouter = Router();
semesterAliasRouter.use(authenticateRequest);
semesterAliasRouter.get('/', validate(isActiveSchema, 'query'), catalogController.semesters);
