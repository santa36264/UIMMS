import { success } from '../utils/apiResponse.js';
import * as svc from '../services/internshipProgressService.js';

export async function getProgress(req, res, next) {
  try {
    const data = await svc.getProgress(req.params.placementId, req.user);
    return success(res, { message: 'Internship progress retrieved', data });
  } catch (err) { return next(err); }
}

export default { getProgress };
