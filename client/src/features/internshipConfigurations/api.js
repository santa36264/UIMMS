import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function listInternshipConfigs(params = {}) {
  return api.get(`/internship-configurations${buildQuery(params)}`);
}
export function getInternshipConfig(id) {
  return api.get(`/internship-configurations/${id}`).then(b => b.data);
}
export function createInternshipConfig(payload) {
  return api.post('/internship-configurations', payload).then(b => b.data);
}
export function updateInternshipConfig(id, payload) {
  return api.patch(`/internship-configurations/${id}`, payload).then(b => b.data);
}

export async function getMyReportingRequirements() {
  const { data } = await api.get(`/internship-configurations/me`);
  return data;
}
