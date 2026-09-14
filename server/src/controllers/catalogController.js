import { success } from '../utils/apiResponse.js';
import * as catalogService from '../services/catalogService.js';

/**
 * Catalog controller (thin). All logic lives in catalogService.
 */

export async function departments(req, res, next) {
  try {
    const items = await catalogService.listDepartments({ isActive: req.query.isActive });
    return success(res, { message: 'Departments retrieved', data: items });
  } catch (err) {
    return next(err);
  }
}

export async function academicYears(req, res, next) {
  try {
    const items = await catalogService.listAcademicYears({ isActive: req.query.isActive });
    return success(res, { message: 'Academic years retrieved', data: items });
  } catch (err) {
    return next(err);
  }
}

export async function semesters(req, res, next) {
  try {
    const items = await catalogService.listSemesters({ isActive: req.query.isActive });
    return success(res, { message: 'Semesters retrieved', data: items });
  } catch (err) {
    return next(err);
  }
}

export default { departments, academicYears, semesters };