import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function listTemplates(params = {}) {
  return api.get(`/evaluation-templates${buildQuery(params)}`);
}

export function getTemplate(id) {
  return api.get(`/evaluation-templates/${id}`).then((body) => body.data);
}

export function listEvaluations(params = {}) {
  return api.get(`/evaluations${buildQuery(params)}`);
}

export function getEvaluation(id) {
  return api.get(`/evaluations/${id}`).then((body) => body.data);
}

export function createEvaluation(payload) {
  return api.post('/evaluations', payload).then((body) => body.data);
}

export function updateEvaluation(id, payload) {
  return api.patch(`/evaluations/${id}`, payload).then((body) => body.data);
}

export function submitEvaluation(id, comments) {
  return api
    .post(`/evaluations/${id}/submit`, comments ? { comments } : {})
    .then((body) => body.data);
}

export function reviewEvaluation(id) {
  return api.post(`/evaluations/${id}/review`, {}).then((body) => body.data);
}

export function publishEvaluation(id) {
  return api.post(`/evaluations/${id}/publish`, {}).then((body) => body.data);
}