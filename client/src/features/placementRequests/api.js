import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function listPlacementRequests(params = {}) {
  return api.get(`/placement-requests${buildQuery(params)}`);
}

export function getPlacementRequest(id) {
  return api.get(`/placement-requests/${id}`).then((body) => body.data);
}

export function createPlacementRequest(payload) {
  return api.post('/placement-requests', payload).then((body) => body.data);
}

export function updatePlacementRequest(id, payload) {
  return api.patch(`/placement-requests/${id}`, payload).then((body) => body.data);
}

export function submitPlacementRequest(id) {
  return api.post(`/placement-requests/${id}/submit`, {}).then((body) => body.data);
}

export function cancelPlacementRequest(id) {
  return api.post(`/placement-requests/${id}/cancel`, {}).then((body) => body.data);
}

export function startReviewPlacementRequest(id) {
  return api.post(`/placement-requests/${id}/start-review`, {}).then((body) => body.data);
}

export function approvePlacementRequest(id) {
  return api.post(`/placement-requests/${id}/approve`, {}).then((body) => body.data);
}

export function rejectPlacementRequest(id, rejectionReason) {
  return api
    .post(`/placement-requests/${id}/reject`, { rejectionReason: rejectionReason || 'Rejected' })
    .then((body) => body.data);
}