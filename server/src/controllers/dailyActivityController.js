import { success } from '../utils/apiResponse.js';
import * as svc from '../services/dailyActivityService.js';

export async function list(req, res, next) {
  try {
    const result = await svc.listActivities(req.user, req.query);
    return success(res, { message: 'Daily activities retrieved', data: result.items, meta: result.meta });
  } catch (err) { return next(err); }
}

export async function getById(req, res, next) {
  try {
    const activity = await svc.getActivity(req.params.id, req.user);
    return success(res, { message: 'Daily activity retrieved', data: activity });
  } catch (err) { return next(err); }
}

export async function create(req, res, next) {
  try {
    const activity = await svc.createActivity(req.body, req.user, req);
    return success(res, { status: 201, message: 'Daily activity created', data: activity });
  } catch (err) { return next(err); }
}

export async function update(req, res, next) {
  try {
    const activity = await svc.updateActivity(req.params.id, req.body, req.user, req);
    return success(res, { message: 'Daily activity updated', data: activity });
  } catch (err) { return next(err); }
}

export async function remove(req, res, next) {
  try {
    await svc.deleteActivity(req.params.id, req.user, req);
    return success(res, { message: 'Daily activity deleted', data: null });
  } catch (err) { return next(err); }
}

export async function submit(req, res, next) {
  try {
    const activity = await svc.submitActivity(req.params.id, req.user, req);
    return success(res, { message: 'Daily activity submitted', data: activity });
  } catch (err) { return next(err); }
}

export async function approve(req, res, next) {
  try {
    const activity = await svc.approveActivity(req.params.id, req.user, req);
    return success(res, { message: 'Daily activity approved', data: activity });
  } catch (err) { return next(err); }
}

export async function returnActivity(req, res, next) {
  try {
    const activity = await svc.returnActivity(req.params.id, req.user, req.body?.reason, req);
    return success(res, { message: 'Daily activity returned for revision', data: activity });
  } catch (err) { return next(err); }
}

export default { list, getById, create, update, remove, submit, approve, returnActivity };
