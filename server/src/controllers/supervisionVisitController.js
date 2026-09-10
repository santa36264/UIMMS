import { success } from '../utils/apiResponse.js';
import * as svc from '../services/supervisionVisitService.js';

export async function list(req, res, next) {
  try {
    const result = await svc.listVisits(req.user, req.query);
    return success(res, { message: 'Supervision visits retrieved', data: result.items, meta: result.meta });
  } catch (err) { return next(err); }
}

export async function getById(req, res, next) {
  try {
    const visit = await svc.getVisit(req.params.id, req.user);
    return success(res, { message: 'Supervision visit retrieved', data: visit });
  } catch (err) { return next(err); }
}

export async function create(req, res, next) {
  try {
    const visit = await svc.createVisit(req.body, req.user, req);
    return success(res, { status: 201, message: 'Supervision visit created', data: visit });
  } catch (err) { return next(err); }
}

export async function update(req, res, next) {
  try {
    const visit = await svc.updateVisit(req.params.id, req.body, req.user, req);
    return success(res, { message: 'Supervision visit updated', data: visit });
  } catch (err) { return next(err); }
}

export default { list, getById, create, update };
