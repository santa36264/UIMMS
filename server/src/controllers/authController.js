import { success } from '../utils/apiResponse.js';
import * as authService from '../services/authService.js';
import { PhotoService } from '../services/photoService.js';

/**
 * Auth controller (thin). All logic lives in authService (+ photoService).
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

export async function changePassword(req, res, next) {
  try {
    await authService.changePassword(req.user.id, req.body.currentPassword, req.body.newPassword, req);
    return success(res, { status: 200, message: 'Password changed. Please sign in again.' });
  } catch (err) {
    return next(err);
  }
}

export async function forgotPassword(req, res, next) {
  try {
    const data = await authService.forgotPassword(req.body.email, req);
    const payload = { message: data.message };
    // Development convenience: echo the reset link when no SMTP host is set.
    if (data.resetUrl && authService.shouldEchoResetLink()) {
      payload.resetUrl = data.resetUrl;
    }
    return success(res, { status: 200, message: payload.message, data: payload });
  } catch (err) {
    return next(err);
  }
}

export async function resetPassword(req, res, next) {
  try {
    await authService.resetPassword(req.body.token, req.body.newPassword, req);
    return success(res, { status: 200, message: 'Password reset successfully. You can now sign in.' });
  } catch (err) {
    return next(err);
  }
}

export async function updatePhoto(req, res, next) {
  try {
    const result = await PhotoService.updatePhoto(req.user.id, req);
    return success(res, { status: 200, message: 'Profile photo updated', data: result });
  } catch (err) {
    return next(err);
  }
}

export default { login, refresh, logout, me, changePassword, forgotPassword, resetPassword, updatePhoto };

export async function activateAccount(req, res, next) {
  try {
    const { token, newPassword } = req.body;
    const data = await authService.activateAccount(token, newPassword, req);
    return success(res, { status: 200, message: data.message, data });
  } catch (err) {
    return next(err);
  }
}

export async function resendActivation(req, res, next) {
  try {
    const { email } = req.body;
    const data = await authService.resendActivationEmail(email, req);
    return success(res, { status: 200, message: data.message, data });
  } catch (err) {
    return next(err);
  }
}
