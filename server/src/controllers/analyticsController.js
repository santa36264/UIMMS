import { success } from '../utils/apiResponse.js';
import * as analyticsService from '../services/analyticsService.js';

/**
 * Analytics controller (thin). All logic lives in analyticsService.
 */

export async function placements(req, res, next) {
  try {
    const data = await analyticsService.placementSummary({
      user: req.user,
      departmentId: req.query.departmentId,
    });
    return success(res, { message: 'Placement analytics retrieved', data });
  } catch (err) {
    return next(err);
  }
}

export async function organizations(req, res, next) {
  try {
    const data = await analyticsService.organizationsSummary({
      user: req.user,
      departmentId: req.query.departmentId,
    });
    return success(res, { message: 'Organization analytics retrieved', data });
  } catch (err) {
    return next(err);
  }
}

export async function supervisors(req, res, next) {
  try {
    const data = await analyticsService.supervisorsSummary({
      user: req.user,
      departmentId: req.query.departmentId,
    });
    return success(res, { message: 'Supervisor analytics retrieved', data });
  } catch (err) {
    return next(err);
  }
}

export async function departments(req, res, next) {
  try {
    const data = await analyticsService.departmentsSummary();
    return success(res, { message: 'Department analytics retrieved', data });
  } catch (err) {
    return next(err);
  }
}

export async function completion(req, res, next) {
  try {
    const data = await analyticsService.completionSummary({
      user: req.user,
      departmentId: req.query.departmentId,
    });
    return success(res, { message: 'Completion analytics retrieved', data });
  } catch (err) {
    return next(err);
  }
}

export async function grades(req, res, next) {
  try {
    const data = await analyticsService.gradeSummary({
      user: req.user,
      departmentId: req.query.departmentId,
    });
    return success(res, { message: 'Grade analytics retrieved', data });
  } catch (err) {
    return next(err);
  }
}

export async function attention(req, res, next) {
  try {
    const data = await analyticsService.attentionSummary({
      user: req.user,
      departmentId: req.query.departmentId,
    });
    return success(res, { message: 'Attention analytics retrieved', data });
  } catch (err) {
    return next(err);
  }
}

export default { placements, organizations, supervisors, departments, completion, grades, attention };