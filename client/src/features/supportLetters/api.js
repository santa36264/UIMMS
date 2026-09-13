import api from '../../services/api';

export function generateSupportLetter(placementId) {
  return api.post(`/placements/${placementId}/support-letter`, {}).then((body) => body.data);
}

export function getSupportLetter(placementId) {
  return api.get(`/placements/${placementId}/support-letter`).then((body) => body.data);
}

export function getSupportLetterDownloadUrl(placementId) {
  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';
  return `${apiBase}/placements/${placementId}/support-letter/download`;
}