import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function listAttendance(params = {}) {
  return api.get(`/attendance${buildQuery(params)}`);
}

export function getAttendance(id) {
  return api.get(`/attendance/${id}`).then((body) => body.data);
}

export function createAttendance(payload) {
  return api.post('/attendance', payload).then((body) => body.data);
}

export function updateAttendance(id, payload) {
  return api.patch(`/attendance/${id}`, payload).then((body) => body.data);
}