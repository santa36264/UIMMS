import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function getAcceptanceStatus(placementId) {
  return api.get(`/placements/${placementId}/acceptance/status`).then((body) => body.data);
}

export function getAcceptance(placementId) {
  return api.get(`/placements/${placementId}/acceptance/`).then((body) => body.data);
}

export function getAcceptanceDetail(placementId) {
  return api.get(`/placements/${placementId}/acceptance/detail`).then((body) => body.data);
}

export function submitAcceptance(placementId, payload) {
  return api.post(`/placements/${placementId}/acceptance/`, payload).then((body) => body.data);
}

export function resubmitAcceptance(placementId, payload) {
  return api.post(`/placements/${placementId}/acceptance/resubmit`, payload).then((body) => body.data);
}

export function reviewAcceptance(placementId) {
  return api.post(`/placements/${placementId}/acceptance/review`, {}).then((body) => body.data);
}

export function rejectAcceptance(placementId, rejectionReason) {
  return api
    .post(`/placements/${placementId}/acceptance/reject`, { rejectionReason: rejectionReason || 'Rejected' })
    .then((body) => body.data);
}

export function verifyAcceptance(placementId) {
  return api.post(`/placements/${placementId}/acceptance/verify`, {}).then((body) => body.data);
}

export function activatePlacement(placementId) {
  return api.post(`/placements/${placementId}/acceptance/activate`, {}).then((body) => body.data);
}

export function listAcceptanceSubmissions(params = {}) {
  return api.get(`/placements/acceptance-submissions${buildQuery(params)}`);
}