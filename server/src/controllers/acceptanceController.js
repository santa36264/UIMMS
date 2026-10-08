import { success } from '../utils/apiResponse.js';
import * as acceptanceService from '../services/acceptanceService.js';

/**
 * Company Acceptance controller (thin). All logic lives in acceptanceService.
 */

export async function getStatus(req, res, next) {
  try {
    const status = await acceptanceService.getAcceptanceStatus(req.params.id, req.user);
    return success(res, { message: 'Acceptance status retrieved', data: status });
  } catch (err) {
    return next(err);
  }
}

export async function get(req, res, next) {
  try {
    const acceptance = await acceptanceService.getAcceptance(req.params.id, req.user);
    return success(res, { message: 'Acceptance retrieved', data: acceptance });
  } catch (err) {
    return next(err);
  }
}

export async function submit(req, res, next) {
  try {
    const acceptance = await acceptanceService.submitAcceptance(
      req.params.id, req.body, req.user, req
    );
    return success(res, { status: 201, message: 'Acceptance submitted', data: acceptance });
  } catch (err) {
    return next(err);
  }
}

export async function resubmit(req, res, next) {
  try {
    const acceptance = await acceptanceService.resubmitAcceptance(
      req.params.id, req.body, req.user, req
    );
    return success(res, { message: 'Acceptance resubmitted', data: acceptance });
  } catch (err) {
    return next(err);
  }
}

export async function list(req, res, next) {
  try {
    const { items, meta } = await acceptanceService.listAcceptances(req.user, req.query);
    return success(res, { message: 'Acceptance submissions retrieved', data: items, meta });
  } catch (err) {
    return next(err);
  }
}

export async function getDetail(req, res, next) {
  try {
    const detail = await acceptanceService.getAcceptanceDetail(req.params.id, req.user);
    return success(res, { message: 'Acceptance detail retrieved', data: detail });
  } catch (err) {
    return next(err);
  }
}

export async function review(req, res, next) {
  try {
    const acceptance = await acceptanceService.reviewAcceptance(
      req.params.id, req.user, req
    );
    return success(res, { message: 'Acceptance under review', data: acceptance });
  } catch (err) {
    return next(err);
  }
}

export async function reject(req, res, next) {
  try {
    const acceptance = await acceptanceService.rejectAcceptance(
      req.params.id, req.body.rejectionReason, req.user, req
    );
    return success(res, { message: 'Acceptance rejected', data: acceptance });
  } catch (err) {
    return next(err);
  }
}

export async function verify(req, res, next) {
  try {
    const acceptance = await acceptanceService.verifyAcceptance(
      req.params.id, req.user, req
    );
    return success(res, { message: 'Acceptance verified', data: acceptance });
  } catch (err) {
    return next(err);
  }
}

export async function activate(req, res, next) {
  try {
    const result = await acceptanceService.activatePlacement(
      req.params.id, req.user, req
    );
    return success(res, { message: 'Placement activated', data: result });
  } catch (err) {
    return next(err);
  }
}

export default {
  getStatus,
  get,
  submit,
  resubmit,
  list,
  getDetail,
  review,
  reject,
  verify,
  activate,
};


// ============================================================
// TASK #5: COMPANY ACCEPTANCE LETTER VERIFICATION
// ============================================================

export async function updateOfficialDetails(req, res, next) {
  try {
    const placement = await acceptanceService.updateCompanyOfficialDetails(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return success(res, { 
      message: 'Company official details updated', 
      data: placement 
    });
  } catch (err) {
    return next(err);
  }
}

export async function verifyStamp(req, res, next) {
  try {
    const { verified } = req.body;
    const placement = await acceptanceService.verifyCompanyStamp(
      req.params.id,
      verified,
      req.user,
      req
    );
    return success(res, { 
      message: verified ? 'Company stamp verified' : 'Company stamp verification removed', 
      data: placement 
    });
  } catch (err) {
    return next(err);
  }
}

export async function getDetails(req, res, next) {
  try {
    const details = await acceptanceService.getAcceptanceDetails(
      req.params.id,
      req.user
    );
    return success(res, { 
      message: 'Acceptance details retrieved', 
      data: details 
    });
  } catch (err) {
    return next(err);
  }
}
