import { success } from '../utils/apiResponse.js';
import * as svc from '../services/weeklyReportService.js';

export async function list(req, res, next) {
  try {
    const result = await svc.listReports(req.user, req.query);
    return success(res, { message: 'Weekly reports retrieved', data: result.items, meta: result.meta });
  } catch (err) { return next(err); }
}

export async function getById(req, res, next) {
  try {
    const report = await svc.getReport(req.params.id, req.user);
    return success(res, { message: 'Weekly report retrieved', data: report });
  } catch (err) { return next(err); }
}

export async function create(req, res, next) {
  try {
    const report = await svc.createReport(req.body, req.user, req);
    return success(res, { status: 201, message: 'Weekly report created', data: report });
  } catch (err) { return next(err); }
}

export async function update(req, res, next) {
  try {
    const report = await svc.updateReport(req.params.id, req.body, req.user, req);
    return success(res, { message: 'Weekly report updated', data: report });
  } catch (err) { return next(err); }
}

export async function submit(req, res, next) {
  try {
    const report = await svc.submitReport(req.params.id, req.user, req);
    return success(res, { message: 'Weekly report submitted', data: report });
  } catch (err) { return next(err); }
}

export async function approve(req, res, next) {
  try {
    const report = await svc.approveReport(req.params.id, req.user, req);
    return success(res, { message: 'Weekly report approved', data: report });
  } catch (err) { return next(err); }
}

export async function returnReport(req, res, next) {
  try {
    const report = await svc.returnReport(req.params.id, req.body, req.user, req);
    return success(res, { message: 'Weekly report returned', data: report });
  } catch (err) { return next(err); }
}

export default { list, getById, create, update, submit, approve, returnReport };
