import { runExport } from '../services/exportService.js';

/**
 * Export controller (Phase 3).
 *
 * GET /exports/:scope                    COORDINATOR / HOD (raw CSV download)
 * GET /exports/:scope?departmentId=xxx   COORDINATOR only (HOD is dept-pinned)
 *
 * Responds with the raw CSV (attachment), not the JSON envelope — the client
 * downloads a file directly. The audit entry is written server-side.
 */
export async function exportScope(req, res, next) {
  try {
    const { scope } = req.params;
    const { departmentId } = req.query;

    const { filename, csv } = await runExport({
      user: req.user,
      scope,
      departmentId,
      req,
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(csv);
  } catch (err) {
    return next(err);
  }
}

export default { exportScope };