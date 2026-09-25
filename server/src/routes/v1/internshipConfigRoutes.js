import { Router } from 'express';
import * as ctrl from '../../controllers/internshipConfigController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { z } from 'zod';

const uuid = z.string().uuid();
const pageLimit = { page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) };

const listSchema  = z.object({ ...pageLimit, isActive: z.coerce.boolean().optional(), departmentId: uuid.optional(), academicYearId: uuid.optional(), sortBy: z.enum(['name','effectiveFrom','createdAt']).default('effectiveFrom'), sortOrder: z.enum(['asc','desc']).default('desc') }).strict();
const idSchema    = z.object({ id: uuid }).strict();
const createSchema = z.object({
  name: z.string().trim().min(1).max(200),
  departmentId: uuid.optional(),
  academicYearId: uuid.optional(),
  requiredReportTypes: z.string().trim().max(200).optional(),
  reportingFrequency: z.enum(['DAILY','WEEKLY','MONTHLY','MILESTONE','ALL']).optional(),
  requiredDocuments: z.array(z.string()).optional(),
  clearanceRequirements: z.array(z.string()).optional(),
  isActive: z.boolean().optional(),
  effectiveFrom: z.string().datetime().or(z.string().date()),
  effectiveTo: z.string().datetime().or(z.string().date()).nullable().optional(),
}).strict();
const updateSchema = createSchema.partial().omit({ name: true }).extend({ name: z.string().trim().min(1).max(200).optional() });

/**
 * Internship Configuration routes (Phase E).
 *
 * GET  /internship-configurations         COORDINATOR/HOD (HOD: own dept)
 * GET  /internship-configurations/:id     COORDINATOR/HOD
 * POST /internship-configurations         COORDINATOR only
 * PATCH /internship-configurations/:id    COORDINATOR only
 */
const router = Router();
router.use(authenticateRequest);
router.get('/me', ctrl.getMyRequirements);
router.use(requireRole('COORDINATOR', 'HOD'));

router.get('/', validate(listSchema, 'query'), ctrl.listConfigs);
router.get('/:id', validate(idSchema, 'params'), ctrl.getConfig);
router.post('/', requireRole('COORDINATOR'), validate(createSchema), ctrl.createConfig);
router.patch('/:id', requireRole('COORDINATOR'), validate(idSchema, 'params'), validate(updateSchema), ctrl.updateConfig);

export default router;
