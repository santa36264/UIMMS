import api from '../../services/api';
import { buildQuery } from '../../utils/query';

/**
 * Audit log read module (Master Fixation). COORDINATOR / HOD (department-scoped server-side).
 * Read-only: no mutations are exposed.
 */

export function listAuditLogs(params = {}) {
  return api.get(`/audit-logs${buildQuery(params)}`);
}

/**
 * Download the filtered audit log CSV using the authenticated client,
 * then trigger a browser save (avoids exposing the export URL publicly).
 */
export async function downloadAuditLogsCsv(params = {}) {
  const response = await api.get(`/audit-logs/export${buildQuery(params)}`, { responseType: 'text' });
  const csv = typeof response.data === 'string' ? response.data : JSON.stringify(response.data);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return csv;
}

export default { listAuditLogs, downloadAuditLogsCsv };