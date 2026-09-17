import { success } from '../utils/apiResponse.js';
import * as svc from '../services/clearanceService.js';

export async function getStatus(req, res, next) {
  try {
    const result = await svc.getStatus(req.user, req.params.placementId);
    return success(res, { data: result });
  } catch (e) { return next(e); }
}

export async function grant(req, res, next) {
  try {
    const record = await svc.grant(req.user, req.params.placementId, req.params.type, req.body?.notes, req);
    return success(res, { message: 'Clearance granted', data: record });
  } catch (e) { return next(e); }
}

export async function reject(req, res, next) {
  try {
    const record = await svc.reject(req.user, req.params.placementId, req.params.type, req.body?.reason, req);
    return success(res, { message: 'Clearance rejected', data: record });
  } catch (e) { return next(e); }
}
