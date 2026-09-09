import { success } from '../utils/apiResponse.js';
import * as placementRequestService from '../services/placementRequestService.js';

/**
 * Placement request controller (thin). Logic lives in placementRequestService.
 */

export async function create(req, res, next) {
  try {
    const request = await placementRequestService.createRequest(req.user.id, req.body, req.user, req);
    return success(res, { status: 201, message: 'Placement request created', data: request });
  } catch (err) {
    return next(err);
  }
}

export async function list(req, res, next) {
  try {
    const { items, meta } = await placementRequestService.listRequests(req.user, req.query);
    return success(res, { message: 'Placement requests retrieved', data: items, meta });
  } catch (err) {
    return next(err);
  }
}

export async function get(req, res, next) {
  try {
    const request = await placementRequestService.getRequest(req.params.id, req.user);
    return success(res, { message: 'Placement request retrieved', data: request });
  } catch (err) {
    return next(err);
  }
}

export async function edit(req, res, next) {
  try {
    const request = await placementRequestService.editRequest(
      req.params.id,
      req.user.id,
      req.body,
      req.user,
      req
    );
    return success(res, { message: 'Placement request updated', data: request });
  } catch (err) {
    return next(err);
  }
}

export async function submit(req, res, next) {
  try {
    const request = await placementRequestService.submitRequest(req.params.id, req.user.id, req);
    return success(res, { message: 'Placement request submitted', data: request });
  } catch (err) {
    return next(err);
  }
}

export async function cancel(req, res, next) {
  try {
    const request = await placementRequestService.cancelRequest(
      req.params.id,
      req.user,
      req,
      req.body.reason
    );
    return success(res, { message: 'Placement request cancelled', data: request });
  } catch (err) {
    return next(err);
  }
}

export async function startReview(req, res, next) {
  try {
    const request = await placementRequestService.startReviewRequest(req.params.id, req.user, req);
    return success(res, { message: 'Placement request review started', data: request });
  } catch (err) {
    return next(err);
  }
}

export async function approve(req, res, next) {
  try {
    const request = await placementRequestService.approveRequest(req.params.id, req.user, req);
    return success(res, { message: 'Placement request approved', data: request });
  } catch (err) {
    return next(err);
  }
}

export async function reject(req, res, next) {
  try {
    const request = await placementRequestService.rejectRequest(
      req.params.id,
      req.user,
      req,
      req.body.rejectionReason
    );
    return success(res, { message: 'Placement request rejected', data: request });
  } catch (err) {
    return next(err);
  }
}

export default { create, list, get, edit, submit, cancel, startReview, approve, reject };