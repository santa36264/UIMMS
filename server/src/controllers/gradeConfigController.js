import { success } from '../utils/apiResponse.js';
import * as gradeConfigService from '../services/gradeConfigService.js';

/**
 * Grade Configuration controller (thin). All logic lives in gradeConfigService.
 */

export async function list(req, res, next) {
  try {
    const { items, meta } = await gradeConfigService.listConfigs({ query: req.query });
    return success(res, { message: 'Grade configurations retrieved', data: items, meta });
  } catch (err) {
    return next(err);
  }
}

export async function getActive(req, res, next) {
  try {
    const config = await gradeConfigService.getActive();
    return success(res, { message: 'Active grade configuration retrieved', data: config });
  } catch (err) {
    return next(err);
  }
}

export async function getById(req, res, next) {
  try {
    const config = await gradeConfigService.getById(req.params.id);
    return success(res, { message: 'Grade configuration retrieved', data: config });
  } catch (err) {
    return next(err);
  }
}

export async function create(req, res, next) {
  try {
    const config = await gradeConfigService.createConfig({ payload: req.body, req });
    return success(res, { status: 201, message: 'Grade configuration created', data: config });
  } catch (err) {
    return next(err);
  }
}

export async function update(req, res, next) {
  try {
    const config = await gradeConfigService.updateConfig({ id: req.params.id, payload: req.body, req });
    return success(res, { message: 'Grade configuration updated', data: config });
  } catch (err) {
    return next(err);
  }
}

export default { list, getActive, getById, create, update };