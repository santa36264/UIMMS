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

/** Submit the acceptance document file (multipart; stored server-side). */
export function submitAcceptance(placementId, file) {
  const formData = new FormData();
  formData.append('file', file);
  return api
    .post(`/placements/${placementId}/acceptance/`, formData, {
      headers: { 'Content-Type': undefined },
    })
    .then((body) => body.data);
}

/** Resubmit a rejected acceptance document file (multipart). */
export function resubmitAcceptance(placementId, file) {
  const formData = new FormData();
  formData.append('file', file);
  return api
    .post(`/placements/${placementId}/acceptance/resubmit`, formData, {
      headers: { 'Content-Type': undefined },
    })
    .then((body) => body.data);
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