import { success } from '../utils/apiResponse.js';
import * as svc from '../services/brandingConfigService.js';

export async function getActive(req, res, next) {
  try {
    const config = await svc.getActive(req.user);
    return success(res, { data: config });
  } catch (e) { return next(e); }
}

export async function getById(req, res, next) {
  try {
    const config = await svc.getById(req.params.id, req.user);
    return success(res, { data: config });
  } catch (e) { return next(e); }
}

export async function list(req, res, next) {
  try {
    const result = await svc.list(req.user, req.query);
    return success(res, { data: result.rows, meta: { total: result.total } });
  } catch (e) { return next(e); }
}

export async function create(req, res, next) {
  try {
    const config = await svc.create(req.user, req.body, req);
    return success(res, { status: 201, message: 'Branding configuration created', data: config });
  } catch (e) { return next(e); }
}

export async function update(req, res, next) {
  try {
    const config = await svc.update(req.user, req.params.id, req.body, req);
    return success(res, { data: config });
  } catch (e) { return next(e); }
}
