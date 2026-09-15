import { success } from '../utils/apiResponse.js';
import * as userService from '../services/userService.js';

/**
 * User profile controller (thin). All logic lives in userService.
 */

export async function me(req, res, next) {
  try {
    const profile = await userService.getMyProfile(req.user);
    return success(res, { message: 'Profile retrieved', data: profile });
  } catch (err) {
    return next(err);
  }
}

export async function updateMe(req, res, next) {
  try {
    const profile = await userService.updateMyProfile(req.user, req.body, req);
    return success(res, { message: 'Profile updated', data: profile });
  } catch (err) {
    return next(err);
  }
}

export async function updateRole(req, res, next) {
  try {
    const result = await userService.updateUserRole(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return success(res, { message: 'User role updated', data: result });
  } catch (err) {
    return next(err);
  }
}

export default { me, updateMe, updateRole };