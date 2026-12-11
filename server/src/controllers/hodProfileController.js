import { success } from '../utils/apiResponse.js';
import * as hodProfileService from '../services/hodProfileService.js';

/**
 * HOD Profile controller (thin). Logic lives in hodProfileService.
 */

export async function list(req, res, next) {
  try {
    const { items, meta } = await hodProfileService.listHodProfiles(req.query);
    return success(res, { message: 'HOD profiles retrieved', data: items, meta });
  } catch (err) {
    return next(err);
  }
}

export async function getById(req, res, next) {
  try {
    const profile = await hodProfileService.getHodProfileById(req.params.id);
    return success(res, { message: 'HOD profile retrieved', data: profile });
  } catch (err) {
    return next(err);
  }
}

export async function create(req, res, next) {
  try {
    const profile = await hodProfileService.createHodProfile(req.body, req.user, req);
    return success(res, {
      status: 201,
      message: profile.activationEmailSent
        ? 'HOD profile created and activation email sent'
        : 'HOD profile created, but activation email could not be sent',
      data: profile,
    });
  } catch (err) {
    return next(err);
  }
}

export async function update(req, res, next) {
  try {
    const profile = await hodProfileService.updateHodProfile(req.params.id, req.body, req.user, req);
    return success(res, { message: 'HOD profile updated', data: profile });
  } catch (err) {
    return next(err);
  }
}

export async function updateStatus(req, res, next) {
  try {
    const profile = await hodProfileService.setHodProfileStatus(
      req.params.id,
      req.body.isActive,
      req.user,
      req
    );
    return success(res, { message: `HOD profile ${req.body.isActive ? 'activated' : 'deactivated'}`, data: profile });
  } catch (err) {
    return next(err);
  }
}

export default { list, getById, create, update, updateStatus };
