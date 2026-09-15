import api from '../../services/api';
import { buildQuery } from '../../utils/query';

export function uploadImport(type, { file, dryRun }) {
  const fd = new FormData();
  fd.append('file', file);
  if (dryRun) fd.append('dryRun', '1');
  return api.post(`/import/${type}`, fd).then((body) => body.data);
}

export function listImportJobs(params = {}) {
  return api.get(`/import/jobs${buildQuery(params)}`).then((body) => body.data);
}

export function getImportJob(id) {
  return api.get(`/import/jobs/${id}`).then((body) => body.data);
}

export function downloadImportTemplate(type) {
  return api.get(`/import/templates/${type}`).then((body) => body);
}