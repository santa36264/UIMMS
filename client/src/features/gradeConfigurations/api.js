import api from '../../services/api';
import { buildQuery } from '../../utils/query';

/**
 * Grade configuration module (Master Fixation).
 * Managed by COORDINATOR + HOD (backend enforces GRADE_CONFIG_MANAGE).
 */

export function listGradeConfigurations(params = {}) {
  return api.get(`/grade-configurations${buildQuery(params)}`);
}

export function getGradeConfiguration(id) {
  return api.get(`/grade-configurations/${id}`).then((body) => body.data);
}

export function getCurrentGradeConfiguration() {
  return api.get('/grade-configurations/current').then((body) => body.data);
}

export function createGradeConfiguration(payload) {
  return api.post('/grade-configurations', payload).then((body) => body.data);
}

export function updateGradeConfiguration(id, payload) {
  return api.patch(`/grade-configurations/${id}`, payload).then((body) => body.data);
}

export default {
  listGradeConfigurations,
  getGradeConfiguration,
  getCurrentGradeConfiguration,
  createGradeConfiguration,
  updateGradeConfiguration,
};