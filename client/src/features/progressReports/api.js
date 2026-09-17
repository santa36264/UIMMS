import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function listProgressReports(placementId, params = {}) {
  return api.get(`/placements/${placementId}/progress-reports${buildQuery(params)}`);
}

export function getProgressReport(placementId, id) {
  return api.get(`/placements/${placementId}/progress-reports/${id}`).then(b => b.data);
}

export function createProgressReport(placementId, payload) {
  return api.post(`/placements/${placementId}/progress-reports`, payload).then(b => b.data);
}

export function updateProgressReport(placementId, id, payload) {
  return api.patch(`/placements/${placementId}/progress-reports/${id}`, payload).then(b => b.data);
}

export function submitProgressReport(placementId, id) {
  return api.post(`/placements/${placementId}/progress-reports/${id}/submit`).then(b => b.data);
}

export function approveProgressReport(placementId, id) {
  return api.post(`/placements/${placementId}/progress-reports/${id}/approve`).then(b => b.data);
}

export function returnProgressReport(placementId, id, reason) {
  return api.post(`/placements/${placementId}/progress-reports/${id}/return`, { reason }).then(b => b.data);
}

export function mentorSignProgressReport(placementId, id) {
  return api.post(`/placements/${placementId}/progress-reports/${id}/mentor-sign`).then(b => b.data);
}

export function getReportSchedule(startDate, endDate) {
  return api.get(`/placements/schedule?startDate=${startDate}&endDate=${endDate}`).then(b => b.data || []);
}
