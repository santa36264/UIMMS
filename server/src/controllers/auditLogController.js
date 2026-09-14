import { success } from '../utils/apiResponse.js';
import * as auditLogService from '../services/auditLogService.js';

/**
 * Audit Log controller (thin). All logic lives in auditLogService.
 */

export async function list(req, res, next) {
  try {
    const { items, meta } = await auditLogService.listAuditLogs({
      user: req.user,
      query: req.query,
    });
    return success(res, { message: 'Audit logs retrieved', data: items, meta });
  } catch (err) {
    return next(err);
  }
}

export async function exportCsv(req, res, next) {
  try {
    const csv = await auditLogService.exportAuditLogs({
      user: req.user,
      query: req.query,
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="audit-logs-${new Date().toISOString().slice(0, 10)}.csv"`
    );
    return res.send(csv);
  } catch (err) {
    return next(err);
  }
}

export default { list, exportCsv };