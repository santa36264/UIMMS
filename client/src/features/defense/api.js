import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function listDefenseSessions(params = {}) {
  return api.get(`/defense-sessions${buildQuery(params)}`);
}

export function getDefenseSession(id) {
  return api.get(`/defense-sessions/${id}`).then((body) => body.data);
}

export function createDefenseSession(payload) {
  return api.post('/defense-sessions', payload).then((body) => body.data);
}

export function updateDefenseSession(id, payload) {
  return api.patch(`/defense-sessions/${id}`, payload).then((body) => body.data);
}

export function startDefenseSession(id) {
  return api.post(`/defense-sessions/${id}/start`, {}).then((body) => body.data);
}

export function completeDefenseSession(id) {
  return api.post(`/defense-sessions/${id}/complete`, {}).then((body) => body.data);
}

export function cancelDefenseSession(id) {
  return api.post(`/defense-sessions/${id}/cancel`, {}).then((body) => body.data);
}

export function listPanelMembers(id) {
  return api.get(`/defense-sessions/${id}/panel-members`).then((body) => body.data);
}

export function addPanelMember(id, payload) {
  return api.post(`/defense-sessions/${id}/panel-members`, payload).then((body) => body.data);
}

export function removePanelMember(id, memberId) {
  return api.delete(`/defense-sessions/${id}/panel-members/${memberId}`).then((body) => body.data);
}

export function listScores(id) {
  return api.get(`/defense-sessions/${id}/scores`).then((body) => body.data);
}

export function createScore(id, payload) {
  return api.post(`/defense-sessions/${id}/scores`, payload).then((body) => body.data);
}

export function updateScore(id, scoreId, payload) {
  return api.patch(`/defense-sessions/${id}/scores/${scoreId}`, payload).then((body) => body.data);
}