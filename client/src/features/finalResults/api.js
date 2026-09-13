import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function listFinalResults(params = {}) {
  return api.get(`/final-results${buildQuery(params)}`);
}

export function getFinalResult(id) {
  return api.get(`/final-results/${id}`).then((body) => body.data);
}

export function getGradeConfiguration() {
  return api.get('/final-results/config').then((body) => body.data);
}

export function getFinalResultByPlacement(placementId) {
  return api.get(`/placements/${placementId}/final-result`).then((body) => body.data);
}

export function calculateFinalResult(placementId) {
  return api.post(`/placements/${placementId}/final-result/calculate`, {}).then((body) => body.data);
}