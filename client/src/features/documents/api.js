import api from '../../services/api';
import { buildQuery } from '../../utils/query';

/**
 * Placement document + review module (Master Fixation).
 * Uploads are multipart; document metadata/download/review live at /documents/:id.
 */

export function listPlacementDocuments(placementId, params = {}) {
  return api.get(`/placements/${placementId}/documents${buildQuery(params)}`);
}

export function getDocument(id) {
  return api.get(`/documents/${id}`).then((body) => body.data);
}

export function getDocumentFileUrl(id) {
  const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';
  return `${apiBase}/documents/${id}/file`;
}

export function uploadPlacementDocument(placementId, { file, type }) {
  const formData = new FormData();
  formData.append('type', type);
  formData.append('fileName', file?.name || file);
  formData.append('file', file);
  return api
    .post(`/placements/${placementId}/documents`, formData, {
      headers: { 'Content-Type': undefined },
    })
    .then((body) => body.data);
}

export function reviewDocument(id, payload) {
  return api.patch(`/documents/${id}`, payload).then((body) => body.data);
}

/** Fetch a document's file through the authenticated client and save it locally. */
export async function downloadDocumentFile(id, fileName) {
  const response = await api.get(`/documents/${id}/file`, { responseType: 'blob' });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName || `document-${id}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return url;
}

export default {
  listPlacementDocuments,
  getDocument,
  getDocumentFileUrl,
  uploadPlacementDocument,
  reviewDocument,
  downloadDocumentFile,
};