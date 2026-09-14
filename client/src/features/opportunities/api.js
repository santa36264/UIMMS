import api from '../../services/api';
import { buildQuery } from '../../utils/query';

/**
 * Internship Opportunities API module.
 * All authenticated roles can browse; COORDINATOR / HOD / COMPANY_SUPERVISOR
 * (own org) can create and update.
 */

export function listOpportunities(params = {}) {
  return api.get(`/opportunities${buildQuery(params)}`);
}

export function getOpportunity(id) {
  return api.get(`/opportunities/${id}`).then((body) => body.data);
}

export function createOpportunity(payload) {
  return api.post('/opportunities', payload).then((body) => body.data);
}

export function updateOpportunity(id, payload) {
  return api.patch(`/opportunities/${id}`, payload).then((body) => body.data);
}

export default { listOpportunities, getOpportunity, createOpportunity, updateOpportunity };
