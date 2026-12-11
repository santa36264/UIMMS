import { success } from '../utils/apiResponse.js';
import * as studentService from '../services/studentService.js';

/**
 * Student management controller (thin).
 * All business logic and dept-scope enforcement lives in studentService.
 */

export async function create(req, res, next) {
  try {
    const profile = await studentService.createStudent(req.body, req.user, req);
    return success(res, {
      status: 201,
      message: profile.activationEmailSent
        ? 'Student account created and activation email sent'
        : 'Student account created, but activation email could not be sent',
      data: profile,
    });
  } catch (err) {
    return next(err);
  }
}

export async function list(req, res, next) {
  try {
    const { items, meta } = await studentService.listStudents(req.user, req.query);
    return success(res, {
      message: 'Students retrieved',
      data: items,
      meta,
    });
  } catch (err) {
    return next(err);
  }
}

export default { create, list };
