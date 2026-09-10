import { success } from '../utils/apiResponse.js';
import * as placementService from '../services/placementService.js';

/**
 * Placement controller (thin). All logic lives in placementService.
 */

export async function list(req, res, next) {
  try {
    const { items, meta } = await placementService.listPlacements(req.user, req.query);
    return success(res, { message: 'Placements retrieved', data: items, meta });
  } catch (err) {
    return next(err);
  }
}

export async function get(req, res, next) {
  try {
    const placement = await placementService.getPlacement(req.params.id, req.user);
    return success(res, { message: 'Placement retrieved', data: placement });
  } catch (err) {
    return next(err);
  }
}

export async function create(req, res, next) {
  try {
    const placement = await placementService.createPlacement(req.body, req.user, req);
    return success(res, { status: 201, message: 'Placement created', data: placement });
  } catch (err) {
    return next(err);
  }
}

export async function createFromRequest(req, res, next) {
  try {
    const placement = await placementService.createPlacementFromRequest(req.body, req.user, req);
    return success(res, { status: 201, message: 'Placement created from approved request', data: placement });
  } catch (err) {
    return next(err);
  }
}

export async function update(req, res, next) {
  try {
    const placement = await placementService.updatePlacement(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return success(res, { message: 'Placement updated', data: placement });
  } catch (err) {
    return next(err);
  }
}

export async function transitionStatus(req, res, next) {
  try {
    const { status, reason } = req.body;
    const placement = await placementService.transitionStatus(
      req.params.id,
      status,
      reason,
      req.user,
      req
    );
    return success(res, { message: 'Placement status updated', data: placement });
  } catch (err) {
    return next(err);
  }
}

export async function statusHistory(req, res, next) {
  try {
    const history = await placementService.getStatusHistory(req.params.id, req.user);
    return success(res, { message: 'Status history retrieved', data: history });
  } catch (err) {
    return next(err);
  }
}

export default { list, get, create, createFromRequest, update, transitionStatus, statusHistory };
