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

/**
 * Fetch the letter PDF through the authenticated client and save it locally
 * (keeps the token out of the URL).
 */
export async function downloadSupportLetter(placementId) {
  const response = await api.get(`/placements/${placementId}/support-letter/download`, {
    responseType: 'blob',
  });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = `support-letter-${placementId}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return url;
}

export default { generateSupportLetter, getSupportLetter, getSupportLetterDownloadUrl, downloadSupportLetter };