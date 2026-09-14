import { Router } from 'express';
import { z } from 'zod';
import * as catalogController from '../../controllers/catalogController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';

/**
 * Catalog routes (Master Fixation).
 * Read-only reference data for authenticated users.
 *
 * GET /catalogs/departments
 * GET /catalogs/academic-years
 * GET /catalogs/semesters
 */

const isActiveQuerySchema = z
  .object({
    isActive: z
      .enum(['true', 'false'], 'isActive must be true or false')
      .transform((v) => v === 'true')
      .optional(),
  })
  .strict();

const catalogRoutes = Router();
catalogRoutes.use(authenticateRequest);

catalogRoutes.get('/departments', validate(isActiveQuerySchema, 'query'), catalogController.departments);
catalogRoutes.get('/academic-years', validate(isActiveQuerySchema, 'query'), catalogController.academicYears);
catalogRoutes.get('/semesters', validate(isActiveQuerySchema, 'query'), catalogController.semesters);

export default catalogRoutes;