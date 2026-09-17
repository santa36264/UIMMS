import { Router } from 'express';
import * as ctrl from '../../controllers/brandingConfigController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole } from '../../middleware/authorize.js';
import { z } from 'zod';

const uuid = z.string().uuid();
const idParams = z.object({ id: uuid }).strict();

const createSchema = z.object({
  universityName: z.string().trim().min(1).max(300),
  collegeName:    z.string().trim().max(300).optional(),
  address:        z.string().trim().optional(),
  phone:          z.string().trim().max(50).optional(),
  email:          z.string().email().optional(),
  website:        z.string().url().optional(),
  referencePrefix: z.string().trim().max(50).optional(),
  referenceStartNumber: z.coerce.number().int().min(1).optional(),
  isActive: z.boolean().optional(),
}).strict();

const updateSchema = createSchema.partial();

/**
 * University Branding Configuration routes (Phase G).
 *
 * GET  /branding-config/active   AUTHENTICATED (safe fields only for non-admins)
 * GET  /branding-config          COORDINATOR — list all versions
 * GET  /branding-config/:id      COORDINATOR
 * POST /branding-config          COORDINATOR
 * PATCH /branding-config/:id     COORDINATOR
 */
const router = Router();
router.use(authenticateRequest);

router.get('/active', ctrl.getActive);
router.get('/', requireRole('COORDINATOR'), ctrl.list);
router.get('/:id', requireRole('COORDINATOR'), validate(idParams, 'params'), ctrl.getById);
router.post('/', requireRole('COORDINATOR'), validate(createSchema), ctrl.create);
router.patch('/:id', requireRole('COORDINATOR'), validate(idParams, 'params'), validate(updateSchema), ctrl.update);

export default router;
