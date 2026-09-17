import { success } from '../utils/apiResponse.js';
import * as opportunityService from '../services/opportunityService.js';

/**
 * Internship Opportunity controller (thin). All logic lives in opportunityService.
 */

export async function list(req, res, next) {
  try {
    const { items, meta } = await opportunityService.listOpportunities({ query: req.query });
    return success(res, { message: 'Opportunities retrieved', data: items, meta });
  } catch (err) {
    return next(err);
  }
}

export async function getById(req, res, next) {
  try {
    const opportunity = await opportunityService.getOpportunity(req.params.id);
    return success(res, { message: 'Opportunity retrieved', data: opportunity });
  } catch (err) {
    return next(err);
  }
}

export async function create(req, res, next) {
  try {
    const opportunity = await opportunityService.createOpportunity({
      user: req.user,
      payload: req.body,
      req,
    });
    return success(res, { status: 201, message: 'Opportunity created', data: opportunity });
  } catch (err) {
    return next(err);
  }
}

export async function update(req, res, next) {
  try {
    const opportunity = await opportunityService.updateOpportunity({
      user: req.user,
      id: req.params.id,
      payload: req.body,
      req,
    });
    return success(res, { message: 'Opportunity updated', data: opportunity });
  } catch (err) {
    return next(err);
  }
}

export default { list, getById, create, update };

// ─── Phase H: Stipend management ─────────────────────────────────────────────

export async function getStipend(req, res, next) {
  try {
    const stipend = await opportunityService.getStipend(req.params.id);
    return success(res, { data: stipend });
  } catch (err) { return next(err); }
}

export async function upsertStipend(req, res, next) {
  try {
    const stipend = await opportunityService.upsertStipend(req.user, req.params.id, req.body);
    return success(res, { message: 'Stipend information saved', data: stipend });
  } catch (err) { return next(err); }
}

export async function deleteStipend(req, res, next) {
  try {
    await opportunityService.deleteStipend(req.user, req.params.id);
    return success(res, { message: 'Stipend information removed' });
  } catch (err) { return next(err); }
}
