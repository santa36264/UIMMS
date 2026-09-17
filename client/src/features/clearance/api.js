import api from '../../services/api';

export function getClearanceStatus(placementId) {
  return api.get(`/placements/${placementId}/clearance`).then(b => b.data);
}

export function grantClearance(placementId, type, notes) {
  return api.post(`/placements/${placementId}/clearance/${type}/grant`, { notes }).then(b => b.data);
}

export function rejectClearance(placementId, type, reason) {
  return api.post(`/placements/${placementId}/clearance/${type}/reject`, { reason }).then(b => b.data);
}
