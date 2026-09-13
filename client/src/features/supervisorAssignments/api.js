import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function listAssignments(params = {}) {
  return api.get(`/supervisor-assignments${buildQuery(params)}`);
}

export function getAssignment(id) {
  return api.get(`/supervisor-assignments/${id}`).then((body) => body.data);
}

export function listMyAssignments(params = {}) {
  return api.get(`/supervisor-assignments/me${buildQuery(params)}`);
}

export function listEligibleSupervisors(params = {}) {
  return api.get(`/supervisor-assignments/eligible-supervisors${buildQuery(params)}`);
}

export function getWorkload(params = {}) {
  return api.get(`/supervisor-assignments/workload${buildQuery(params)}`);
}

export function proposeAssignment(payload) {
  return api.post('/supervisor-assignments', payload).then((body) => body.data);
}

export function reassignAssignment(id, payload) {
  return api.post(`/supervisor-assignments/${id}/reassign`, payload).then((body) => body.data);
}

export function approveAssignment(id) {
  return api.post(`/supervisor-assignments/${id}/approve`, {}).then((body) => body.data);
}

export function rejectAssignment(id, reason) {
  return api
    .post(`/supervisor-assignments/${id}/reject`, { reason: reason || 'Rejected' })
    .then((body) => body.data);
}

export function adjustAssignment(id, academicSupervisorId, reason) {
  return api
    .post(`/supervisor-assignments/${id}/adjust`, { academicSupervisorId, reason: reason || undefined })
    .then((body) => body.data);
}

export function getMySupervisor(placementId) {
  return api.get(`/placements/${placementId}/supervisor-assignment`).then((body) => body.data);
}