import { success } from '../utils/apiResponse.js';
import * as svc from '../services/attendanceService.js';

export async function list(req, res, next) {
  try {
    const result = await svc.listAttendance(req.user, req.query);
    return success(res, { message: 'Attendance records retrieved', data: result.items, meta: result.meta });
  } catch (err) { return next(err); }
}

export async function getById(req, res, next) {
  try {
    const record = await svc.getAttendanceRecord(req.params.id, req.user);
    return success(res, { message: 'Attendance record retrieved', data: record });
  } catch (err) { return next(err); }
}

export async function create(req, res, next) {
  try {
    const record = await svc.recordAttendance(req.body, req.user, req);
    return success(res, { status: 201, message: 'Attendance recorded', data: record });
  } catch (err) { return next(err); }
}

export async function update(req, res, next) {
  try {
    const record = await svc.updateAttendance(req.params.id, req.body, req.user, req);
    return success(res, { message: 'Attendance record updated', data: record });
  } catch (err) { return next(err); }
}

export default { list, getById, create, update };
