import { success } from '../utils/apiResponse.js';
import * as authService from '../services/authService.js';

/**
 * Auth controller (thin). All logic lives in authService.
 */

export async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const data = await authService.login(email, password, req);
    return success(res, { status: 200, message: 'Login successful', data });
  } catch (err) {
    return next(err);
  }
}

export async function refresh(req, res, next) {
  try {
    const data = await authService.refresh(req.body.refreshToken, req);
    return success(res, { status: 200, message: 'Token refreshed', data });
  } catch (err) {
    return next(err);
  }
}

export async function logout(req, res, next) {
  try {
    await authService.logout(req.user.id, req.body.refreshToken, req);
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
}

export async function me(req, res, next) {
  try {
    const data = await authService.getUserIdentity(req.user.id);
    return success(res, { status: 200, message: 'Current user', data });
  } catch (err) {
    return next(err);
  }
}

export default { login, refresh, logout, me };