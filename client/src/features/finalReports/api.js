import api from '../../services/api';

/**
 * Final report module (Master Fixation).
 * Placement-scoped: GET (own) / POST create+submit.
 * Reviewer: PATCH /final-reports/:id (status + comments).
 */

export function getFinalReportByPlacement(placementId) {
  return api.get(`/placements/${placementId}/final-report`).then((body) => body.data);
}

export function createFinalReport(placementId, payload) {
  return api.post(`/placements/${placementId}/final-report`, payload).then((body) => body.data);
}

export function updateFinalReport(reportId, payload) {
  return api.patch(`/final-reports/${reportId}`, payload).then((body) => body.data);
}

export default { getFinalReportByPlacement, createFinalReport, updateFinalReport };