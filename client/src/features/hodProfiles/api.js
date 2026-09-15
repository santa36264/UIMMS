import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function listHodProfiles(params = {}) {
  return api.get(`/hod-profiles${buildQuery(params)}`);
}

export function getHodProfile(id) {
  return api.get(`/hod-profiles/${id}`).then((body) => body.data);
}

export function createHodProfile(payload) {
  return api.post('/hod-profiles', payload).then((body) => body.data);
}

export function updateHodProfile(id, payload) {
  return api.patch(`/hod-profiles/${id}`, payload).then((body) => body.data);
}

export function setHodProfileStatus(id, isActive) {
  return api.patch(`/hod-profiles/${id}/status`, { isActive }).then((body) => body.data);
}

export function setUserRole(userId, role, action) {
  return api.patch(`/users/${userId}/roles`, { role, action }).then((body) => body.data);
}