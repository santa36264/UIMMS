import { success } from '../utils/apiResponse.js';
import * as svc from '../services/progressReportService.js';

export async function list(req, res, next) {
  try {
    const { rows, meta } = await svc.list(req.user, req.params.placementId, req.query);
    return success(res, { data: rows, meta });
  } catch (e) { return next(e); }
}

export async function getById(req, res, next) {
  try {
    const report = await svc.getById(req.user, req.params.id, req.params.placementId);
    return success(res, { data: report });
  } catch (e) { return next(e); }
}

export async function create(req, res, next) {
  try {
    const report = await svc.create(req.user, req.params.placementId, req.body, req);
    return success(res, { status: 201, message: 'Progress report created', data: report });
  } catch (e) { return next(e); }
}

export async function update(req, res, next) {
  try {
    const report = await svc.update(req.user, req.params.id, req.params.placementId, req.body, req);
    return success(res, { data: report });
  } catch (e) { return next(e); }
}

export async function submit(req, res, next) {
  try {
    const report = await svc.submit(req.user, req.params.id, req.params.placementId, req);
    return success(res, { message: 'Report submitted', data: report });
  } catch (e) { return next(e); }
}

export async function approve(req, res, next) {
  try {
    const report = await svc.approve(req.user, req.params.id, req.params.placementId, req);
    return success(res, { message: 'Report approved', data: report });
  } catch (e) { return next(e); }
}

export async function returnReport(req, res, next) {
  try {
    const report = await svc.returnReport(req.user, req.params.id, req.params.placementId, req.body?.reason, req);
    return success(res, { message: 'Report returned', data: report });
  } catch (e) { return next(e); }
}

export async function mentorSignOff(req, res, next) {
  try {
    const report = await svc.mentorSignOff(req.user, req.params.id, req.params.placementId, req);
    return success(res, { message: 'Report signed by mentor', data: report });
  } catch (e) { return next(e); }
}

export async function schedule(req, res, next) {
  try {
    const { startDate, endDate } = req.query;
    if (!startDate || !endDate)
      return res.status(422).json({ success: false, message: 'startDate and endDate are required' });
    const items = svc.generateMonthlySchedule(startDate, endDate);
    return success(res, { data: items });
  } catch (e) { return next(e); }
}
