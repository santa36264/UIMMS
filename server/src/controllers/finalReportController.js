import { success } from '../utils/apiResponse.js';
import * as svc from '../services/finalReportService.js';

/**
 * Final Report controller (thin). All logic lives in finalReportService.
 */

export async function get(req, res, next) {
  try {
    const report = await svc.getFinalReport({ user: req.user, placementId: req.params.id });
    return success(res, { message: 'Final report retrieved', data: report });
  } catch (err) {
    return next(err);
  }
}

export async function submit(req, res, next) {
  try {
    const report = await svc.submitFinalReport({
      user: req.user,
      placementId: req.params.id,
      payload: req.body,
      req,
    });
    return success(res, { status: 201, message: 'Final report submitted', data: report });
  } catch (err) {
    return next(err);
  }
}

export async function review(req, res, next) {
  try {
    const report = await svc.reviewFinalReport({
      user: req.user,
      reportId: req.params.id,
      payload: req.body,
      req,
    });
    return success(res, { message: 'Final report updated', data: report });
  } catch (err) {
    return next(err);
  }
}

export default { get, submit, review };