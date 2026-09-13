import { success } from '../utils/apiResponse.js';
import * as svc from '../services/defenseService.js';

// ── Sessions ────────────────────────────────────────────────────────────────

export async function list(req, res, next) {
  try {
    const result = await svc.listSessions(req.user, req.query);
    return success(res, { message: 'Defense sessions retrieved', data: result.items, meta: result.meta });
  } catch (err) { return next(err); }
}

export async function getById(req, res, next) {
  try {
    const session = await svc.getSession(req.params.id, req.user);
    return success(res, { message: 'Defense session retrieved', data: session });
  } catch (err) { return next(err); }
}

export async function create(req, res, next) {
  try {
    const session = await svc.createSession(req.body, req.user, req);
    return success(res, { status: 201, message: 'Defense session created', data: session });
  } catch (err) { return next(err); }
}

export async function update(req, res, next) {
  try {
    const session = await svc.updateSession(req.params.id, req.body, req.user, req);
    return success(res, { message: 'Defense session updated', data: session });
  } catch (err) { return next(err); }
}

export async function start(req, res, next) {
  try {
    const session = await svc.transitionDefense(req.params.id, 'IN_PROGRESS', req.user, req);
    return success(res, { message: 'Defense session started', data: session });
  } catch (err) { return next(err); }
}

export async function complete(req, res, next) {
  try {
    const session = await svc.transitionDefense(req.params.id, 'COMPLETED', req.user, req);
    return success(res, { message: 'Defense session completed', data: session });
  } catch (err) { return next(err); }
}

export async function cancel(req, res, next) {
  try {
    const session = await svc.transitionDefense(req.params.id, 'CANCELLED', req.user, req);
    return success(res, { message: 'Defense session cancelled', data: session });
  } catch (err) { return next(err); }
}

// ── Panel members ───────────────────────────────────────────────────────────

export async function listPanelMembers(req, res, next) {
  try {
    const members = await svc.listPanelMembers(req.params.id, req.user);
    return success(res, { message: 'Defense panel members retrieved', data: members });
  } catch (err) { return next(err); }
}

export async function addPanelMember(req, res, next) {
  try {
    const member = await svc.addPanelMember(req.params.id, req.body, req.user, req);
    return success(res, { status: 201, message: 'Panel member added', data: member });
  } catch (err) { return next(err); }
}

export async function removePanelMember(req, res, next) {
  try {
    const removed = await svc.removePanelMember(req.params.id, req.params.memberId, req.user, req);
    return success(res, { message: 'Panel member removed', data: removed });
  } catch (err) { return next(err); }
}

// ── Scores ──────────────────────────────────────────────────────────────────

export async function listScores(req, res, next) {
  try {
    const result = await svc.listScores(req.params.id, req.user);
    return success(res, { message: 'Defense scores retrieved', data: result.scores, meta: result.totals });
  } catch (err) { return next(err); }
}

export async function createScore(req, res, next) {
  try {
    const score = await svc.createScore(req.params.id, req.body, req.user, req);
    return success(res, { status: 201, message: 'Defense score recorded', data: score });
  } catch (err) { return next(err); }
}

export async function updateScore(req, res, next) {
  try {
    const score = await svc.updateScore(req.params.id, req.params.scoreId, req.body, req.user, req);
    return success(res, { message: 'Defense score updated', data: score });
  } catch (err) { return next(err); }
}

export default {
  list,
  getById,
  create,
  update,
  start,
  complete,
  cancel,
  listPanelMembers,
  addPanelMember,
  removePanelMember,
  listScores,
  createScore,
  updateScore,
};