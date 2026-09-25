import api from '../../services/api';
import { buildQuery } from '../../utils/query';

/**
 * Analytics module (Master Fixation). Read-only; COORDINATOR / HOD.
 * The backend is authoritative — these helpers only wrap the endpoints.
 */

export function getPlacementAnalytics(params = {}) {
  return api.get(`/analytics/placements${buildQuery(params)}`).then((body) => body.data);
}

export function getOrganizationAnalytics(params = {}) {
  return api.get(`/analytics/organizations${buildQuery(params)}`).then((body) => body.data || []);
}

export function getSupervisorAnalytics(params = {}) {
  return api.get(`/analytics/supervisors${buildQuery(params)}`).then((body) => body.data);
}

export function getDepartmentAnalytics(params = {}) {
  return api.get(`/analytics/departments${buildQuery(params)}`).then((body) => body.data || []);
}

export function getCompletionAnalytics(params = {}) {
  return api.get(`/analytics/completion${buildQuery(params)}`).then((body) => body.data);
}

export function getGradeAnalytics(params = {}) {
  return api.get(`/analytics/grades${buildQuery(params)}`).then((body) => body.data);
}

/** G3 Attention workspace: server-scoped counts. No departmentId/supervisorId
 * is ever sent for authorization — the server derives scope from the session. */
export function getAttentionAnalytics(params = {}) {
  return api.get(`/analytics/attention${buildQuery(params)}`).then((body) => body.data);
}

export default {
  getPlacementAnalytics,
  getOrganizationAnalytics,
  getSupervisorAnalytics,
  getDepartmentAnalytics,
  getCompletionAnalytics,
  getGradeAnalytics,
  getAttentionAnalytics,
};