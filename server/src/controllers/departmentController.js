import { success } from '../utils/apiResponse.js';
import * as departmentService from '../services/departmentService.js';

/**
 * Department controller (Phase A — System-fix).
 * Thin; all logic (incl. audit + uniqueness) lives in departmentService.
 * Reads open to all authenticated users; writes gated by DEPARTMENT_MANAGE
 * at the route layer.
 */

export async function list(req, res, next) {
  try {
    const result = await departmentService.listDepartments({
      user: req.user,
      page: req.query.page,
      limit: req.query.limit,
      search: req.query.search,
      isActive: req.query.isActive,
      sortBy: req.query.sortBy,
      sortOrder: req.query.sortOrder,
    });
    return success(res, {
      message: 'Departments retrieved',
      data: result.rows,
      meta: result.meta,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getById(req, res, next) {
  try {
    const dept = await departmentService.getDepartment(req.params.id);
    return success(res, { message: 'Department retrieved', data: dept });
  } catch (err) {
    return next(err);
  }
}

export async function create(req, res, next) {
  try {
    const dept = await departmentService.createDepartment(req.body, req);
    return success(res, { status: 201, message: 'Department created', data: dept });
  } catch (err) {
    return next(err);
  }
}

export async function update(req, res, next) {
  try {
    const dept = await departmentService.updateDepartment(req.params.id, req.body, req);
    return success(res, { message: 'Department updated', data: dept });
  } catch (err) {
    return next(err);
  }
}

export async function updateStatus(req, res, next) {
  try {
    const dept = await departmentService.updateDepartment(
      req.params.id,
      { isActive: req.body.isActive },
      req
    );
    return success(res, {
      message: dept.isActive ? 'Department activated' : 'Department deactivated',
      data: dept,
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteDept(req, res, next) {
  try {
    await departmentService.deleteDepartment(req.params.id, req);
    return success(res, { status: 200, message: 'Department deleted permanently', data: null });
  } catch (err) {
    return next(err);
  }
}

export default { list, getById, create, update, updateStatus, deleteDept };