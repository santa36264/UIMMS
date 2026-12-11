import { success } from '../utils/apiResponse.js';
import * as companySupervisorService from '../services/companySupervisorService.js';

/**
 * Company supervisor controller (thin). Logic lives in companySupervisorService.
 */

export async function list(req, res, next) {
  try {
    const { items, meta } = await companySupervisorService.listCompanySupervisors(req.query);
    return success(res, { message: 'Company supervisors retrieved', data: items, meta });
  } catch (err) {
    return next(err);
  }
}

export async function getById(req, res, next) {
  try {
    const profile = await companySupervisorService.getCompanySupervisorById(
      req.params.id,
      req.user
    );
    return success(res, { message: 'Company supervisor retrieved', data: profile });
  } catch (err) {
    return next(err);
  }
}

export async function create(req, res, next) {
  try {
    const profile = await companySupervisorService.createCompanySupervisor(
      req.body,
      req.user,
      req
    );
    return success(res, {
      status: 201,
      message: profile.activationEmailSent
        ? 'Company supervisor created and activation email sent'
        : 'Company supervisor created, but activation email could not be sent',
      data: profile,
    });
  } catch (err) {
    return next(err);
  }
}

export async function update(req, res, next) {
  try {
    const profile = await companySupervisorService.updateCompanySupervisor(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return success(res, { message: 'Company supervisor updated', data: profile });
  } catch (err) {
    return next(err);
  }
}

export async function updateStatus(req, res, next) {
  try {
    const profile = await companySupervisorService.setCompanySupervisorStatus(
      req.params.id,
      req.body.isActive,
      req.user,
      req
    );
    return success(res, { message: 'Company supervisor status updated', data: profile });
  } catch (err) {
    return next(err);
  }
}

export async function ownProfile(req, res, next) {
  try {
    const profile = await companySupervisorService.getOwnProfile(req.user);
    return success(res, { message: 'Own profile retrieved', data: profile });
  } catch (err) {
    return next(err);
  }
}

export async function ownStudents(req, res, next) {
  try {
    const { items, meta } = await companySupervisorService.listOwnStudents(req.user, req.query);
    return success(res, { message: 'Students retrieved', data: items, meta });
  } catch (err) {
    return next(err);
  }
}

export async function ownPlacements(req, res, next) {
  try {
    const { items, meta } = await companySupervisorService.listOwnPlacements(req.user, req.query);
    return success(res, { message: 'Placements retrieved', data: items, meta });
  } catch (err) {
    return next(err);
  }
}

export default { list, getById, create, update, updateStatus, ownProfile, ownStudents, ownPlacements };