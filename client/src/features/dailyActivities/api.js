import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function listActivities(params = {}) {
  return api.get(`/daily-activities${buildQuery(params)}`);
}

export function getDailyActivities(params = {}) {
  return api.get(`/daily-activities${buildQuery(params)}`).then((body) => body.data);
}

export function getActivity(id) {
  return api.get(`/daily-activities/${id}`).then((body) => body.data);
}

export function createActivity(payload) {
  return api.post('/daily-activities', payload).then((body) => body.data);
}

export function updateActivity(id, payload) {
  return api.patch(`/daily-activities/${id}`, payload).then((body) => body.data);
}

export function deleteActivity(id) {
  return api.delete(`/daily-activities/${id}`).then((body) => body.data);
}

export function submitActivity(id) {
  return api.post(`/daily-activities/${id}/submit`).then((body) => body.data);
}

export function approveActivity(id) {
  return api.post(`/daily-activities/${id}/approve`).then((body) => body.data);
}

export function returnActivity(id, reason) {
  return api.post(`/daily-activities/${id}/return`, { reason }).then((body) => body.data);
}