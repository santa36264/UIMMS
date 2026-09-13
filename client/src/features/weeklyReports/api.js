import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function listReports(params = {}) {
  return api.get(`/weekly-reports${buildQuery(params)}`);
}

export function getReport(id) {
  return api.get(`/weekly-reports/${id}`).then((body) => body.data);
}

export function createReport(payload) {
  return api.post('/weekly-reports', payload).then((body) => body.data);
}

export function updateReport(id, payload) {
  return api.patch(`/weekly-reports/${id}`, payload).then((body) => body.data);
}

export function submitReport(id) {
  return api.post(`/weekly-reports/${id}/submit`, {}).then((body) => body.data);
}

export function approveReport(id) {
  return api.post(`/weekly-reports/${id}/approve`, {}).then((body) => body.data);
}

export function returnReport(id, reason) {
  return api.post(`/weekly-reports/${id}/return`, { reason: reason || 'Returned' }).then((body) => body.data);
}