import { Router } from 'express';
import * as userController from '../../controllers/userController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { updateProfileSchema } from '../../validators/userValidators.js';

/**
 * User profile routes (Master Fixation).
 *
 * Only audience-visible profile fields are exposed/editable; authorization and
 * role data are read-only and never changeable through these endpoints.
 */

const userRouter = Router();
userRouter.use(authenticateRequest);

userRouter.get('/me', userController.me);
userRouter.patch('/me', validate(updateProfileSchema), userController.updateMe);

export default userRouter;