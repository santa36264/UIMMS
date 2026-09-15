import { Router } from 'express';
import * as userController from '../../controllers/userController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole, requirePermission } from '../../middleware/authorize.js';
import { Permissions } from '../../auth/permissions.js';
import {
  updateProfileSchema,
  updateUserRoleSchema,
} from '../../validators/userValidators.js';
import { z } from 'zod';

/**
 * User routes.
 *
 * /api/v1/users
 *
 *   GET   /users/me                any authenticated  own profile (safe fields)
 *   PATCH /users/me                any authenticated  editable display fields
 *   PATCH /users/:id/roles         COORDINATOR        add/remove supplemental role
 *
 * Security notes:
 *   - Self-service endpoints derive identity exclusively from req.user.
 *   - Role changes require COORDINATOR + users:change-role permission. The role
 *     value is restricted by validator enum; the target role may never be HOD.
 */

const userRouter = Router();
userRouter.use(authenticateRequest);

userRouter.get('/me', userController.me);
userRouter.patch('/me', validate(updateProfileSchema), userController.updateMe);

const userIdParamsSchema = z
  .object({ id: z.uuid('Valid user UUID required') })
  .strict();

userRouter.patch(
  '/:id/roles',
  requireRole('COORDINATOR'),
  requirePermission(Permissions.USERS_CHANGE_ROLE),
  validate(userIdParamsSchema, 'params'),
  validate(updateUserRoleSchema),
  userController.updateRole
);

export default userRouter;