import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function listAcademicSupervisors(params = {}) {
  return api.get(`/academic-supervisors${buildQuery(params)}`);
}

export function getAcademicSupervisor(id) {
  return api.get(`/academic-supervisors/${id}`).then((r) => r.data);
}

export function createAcademicSupervisor(payload) {
  return api.post('/academic-supervisors', payload).then((r) => r.data);
}

export function updateAcademicSupervisor(id, payload) {
  return api.patch(`/academic-supervisors/${id}`, payload).then((r) => r.data);
}

export function setAcademicSupervisorStatus(id, isActive) {
  return api.patch(`/academic-supervisors/${id}/status`, { isActive }).then((r) => r.data);
}
