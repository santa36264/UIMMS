import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function listVisits(params = {}) {
  return api.get(`/supervision-visits${buildQuery(params)}`);
}

export function getVisit(id) {
  return api.get(`/supervision-visits/${id}`).then((body) => body.data);
}

export function createVisit(payload) {
  return api.post('/supervision-visits', payload).then((body) => body.data);
}

export function updateVisit(id, payload) {
  return api.patch(`/supervision-visits/${id}`, payload).then((body) => body.data);
}