import { success } from '../utils/apiResponse.js';
import * as svc from '../services/academicSupervisorService.js';

/**
 * Academic Supervisor controller (Option A).
 * Thin layer — all auth/scope/business logic lives in the service.
 */

export async function list(req, res, next) {
  try {
    const result = await svc.listAcademicSupervisors(req.user, {
      page:         req.query.page,
      limit:        req.query.limit,
      search:       req.query.search,
      departmentId: req.query.departmentId,
      isActive:     req.query.isActive === undefined ? undefined : req.query.isActive === 'true',
    });
    return success(res, { message: 'Academic supervisors retrieved', data: result.rows, meta: result.meta });
  } catch (err) { return next(err); }
}

export async function getById(req, res, next) {
  try {
    const profile = await svc.getAcademicSupervisor(req.user, req.params.id);
    return success(res, { message: 'Academic supervisor retrieved', data: profile });
  } catch (err) { return next(err); }
}

export async function create(req, res, next) {
  try {
    const profile = await svc.createAcademicSupervisor(req.user, req.body, req);
    return success(res, {
      status: 201,
      message: profile.activationEmailSent
        ? 'Academic supervisor created and activation email sent'
        : 'Academic supervisor created, but activation email could not be sent',
      data: profile,
    });
  } catch (err) { return next(err); }
}

export async function update(req, res, next) {
  try {
    const profile = await svc.updateAcademicSupervisor(req.user, req.params.id, req.body, req);
    return success(res, { message: 'Academic supervisor updated', data: profile });
  } catch (err) { return next(err); }
}

export async function updateStatus(req, res, next) {
  try {
    const profile = await svc.setAcademicSupervisorStatus(req.user, req.params.id, req.body.isActive, req);
    return success(res, {
      message: profile.isActive ? 'Academic supervisor activated' : 'Academic supervisor deactivated',
      data: profile,
    });
  } catch (err) { return next(err); }
}
