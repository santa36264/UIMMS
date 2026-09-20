import { success } from '../utils/apiResponse.js';
import * as svc from '../services/internshipConfigService.js';

export async function listConfigs(req, res, next) {
  try {
    const { rows, meta } = await svc.list(req.user, req.query);
    return success(res, { data: rows, meta });
  } catch (e) { return next(e); }
}

export async function getConfig(req, res, next) {
  try {
    const config = await svc.getById(req.user, req.params.id);
    return success(res, { data: config });
  } catch (e) { return next(e); }
}

export async function createConfig(req, res, next) {
  try {
    const config = await svc.create(req.user, req.body, req);
    return success(res, { status: 201, message: 'Configuration created', data: config });
  } catch (e) { return next(e); }
}

export async function updateConfig(req, res, next) {
  try {
    const config = await svc.update(req.user, req.params.id, req.body, req);
    return success(res, { data: config });
  } catch (e) { return next(e); }
}

/**
 * GET /internship-configurations/me  (STUDENT, ROLE-GATED IN ROUTES)
 * Thin passthrough — all authorization and resolution live in the service.
 */
export async function getMyRequirements(req, res, next) {
  try {
    const data = await svc.getEffectiveForStudent(req.user, req);
    return success(res, { data });
  } catch (e) { return next(e); }
}

/**
 * GET /internship-configurations/me  (STUDENT)
 *
 * Student-facing read-only surface. The authenticated student (from the
 * session — req.user) has their own placement, department and applicable
 * configuration resolved server-side. No studentId / departmentId /
 * configurationId is accepted from the client.
 */
export async function getMyRequirements(req, res, next) {
  try {
    const requirements = await svc.getEffectiveForStudent(req.user, req);
    return success(res, { data: requirements });
  } catch (e) { return next(e); }
}
