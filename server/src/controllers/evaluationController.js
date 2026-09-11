import { success } from '../utils/apiResponse.js';
import * as svc from '../services/evaluationService.js';

// ── Templates ─────────────────────────────────────────────────────────────

export async function listTemplates(req, res, next) {
  try {
    const result = await svc.listTemplates(req.user, req.query);
    return success(res, { message: 'Evaluation templates retrieved', data: result.items, meta: result.meta });
  } catch (err) { return next(err); }
}

export async function getTemplate(req, res, next) {
  try {
    const template = await svc.getTemplate(req.params.id);
    return success(res, { message: 'Evaluation template retrieved', data: template });
  } catch (err) { return next(err); }
}

// ── Evaluations ───────────────────────────────────────────────────────────

export async function list(req, res, next) {
  try {
    const result = await svc.listEvaluations(req.user, req.query);
    return success(res, { message: 'Evaluations retrieved', data: result.items, meta: result.meta });
  } catch (err) { return next(err); }
}

export async function getById(req, res, next) {
  try {
    const evaluation = await svc.getEvaluation(req.params.id, req.user);
    return success(res, { message: 'Evaluation retrieved', data: evaluation });
  } catch (err) { return next(err); }
}

export async function create(req, res, next) {
  try {
    const evaluation = await svc.createEvaluation(req.body, req.user, req);
    return success(res, { status: 201, message: 'Evaluation created', data: evaluation });
  } catch (err) { return next(err); }
}

export async function update(req, res, next) {
  try {
    const evaluation = await svc.updateEvaluation(req.params.id, req.body, req.user, req);
    return success(res, { message: 'Evaluation updated', data: evaluation });
  } catch (err) { return next(err); }
}

export async function submit(req, res, next) {
  try {
    const evaluation = await svc.submitEvaluation(req.params.id, req.body, req.user, req);
    return success(res, { message: 'Evaluation submitted', data: evaluation });
  } catch (err) { return next(err); }
}

export async function review(req, res, next) {
  try {
    const evaluation = await svc.reviewEvaluation(req.params.id, req.user, req);
    return success(res, { message: 'Evaluation marked as reviewed', data: evaluation });
  } catch (err) { return next(err); }
}

export async function publish(req, res, next) {
  try {
    const evaluation = await svc.publishEvaluation(req.params.id, req.user, req);
    return success(res, { message: 'Evaluation published', data: evaluation });
  } catch (err) { return next(err); }
}

export default { listTemplates, getTemplate, list, getById, create, update, submit, review, publish };
