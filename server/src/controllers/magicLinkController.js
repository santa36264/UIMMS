import { success } from '../utils/apiResponse.js';
import * as magicLinkService from '../services/magicLinkService.js';

/**
 * Company evaluation magic-link controller (thin).
 * All logic lives in magicLinkService.
 */

export async function generate(req, res, next) {
  try {
    const result = await magicLinkService.generateToken({
      user: req.user,
      placementId: req.params.id,
      req,
    });
    return success(res, { status: 201, message: 'Evaluation link generated', data: result });
  } catch (err) {
    return next(err);
  }
}

export async function getForm(req, res, next) {
  try {
    const form = await magicLinkService.getEvaluationForm(req.params.token);
    return success(res, { message: 'Evaluation form retrieved', data: form });
  } catch (err) {
    return next(err);
  }
}

export async function submit(req, res, next) {
  try {
    const evaluation = await magicLinkService.submitEvaluation(req.params.token, req.body, req);
    return success(res, { status: 201, message: 'Company evaluation submitted', data: evaluation });
  } catch (err) {
    return next(err);
  }
}

export default { generate, getForm, submit };