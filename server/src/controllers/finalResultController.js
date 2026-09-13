import { success } from '../utils/apiResponse.js';
import * as svc from '../services/finalResultService.js';

export async function config(req, res, next) {
  try {
    const config = await svc.getActiveGradeConfiguration();
    return success(res, { message: 'Active grade configuration retrieved', data: config });
  } catch (err) { return next(err); }
}

export async function list(req, res, next) {
  try {
    const result = await svc.listFinalResults(req.user, req.query);
    return success(res, { message: 'Final results retrieved', data: result.items, meta: result.meta });
  } catch (err) { return next(err); }
}

export async function getById(req, res, next) {
  try {
    const result = await svc.getFinalResult(req.params.id, req.user);
    return success(res, { message: 'Final result retrieved', data: result });
  } catch (err) { return next(err); }
}

export async function getByPlacement(req, res, next) {
  try {
    const result = await svc.getFinalResultByPlacement(req.params.id, req.user);
    return success(res, { message: 'Final result retrieved', data: result });
  } catch (err) { return next(err); }
}

export async function calculate(req, res, next) {
  try {
    const result = await svc.calculateFinalResult(req.params.id, req.user, req);
    return success(res, { status: 201, message: 'Final result calculated', data: result });
  } catch (err) { return next(err); }
}

export default { config, list, getById, getByPlacement, calculate };