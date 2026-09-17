import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function listDepartments(params = {}) {
  return api.get(`/departments${buildQuery(params)}`);
}

export function getDepartment(id) {
  return api.get(`/departments/${id}`).then((body) => body.data);
}

export function createDepartment(payload) {
  return api.post('/departments', payload).then((body) => body.data);
}

export function updateDepartment(id, payload) {
  return api.patch(`/departments/${id}`, payload).then((body) => body.data);
}

export function setDepartmentStatus(id, isActive) {
  return api.patch(`/departments/${id}/status`, { isActive }).then((body) => body.data);
}

export function deleteDepartment(id) {
  return api.delete(`/departments/${id}`).then((body) => body.data);
}