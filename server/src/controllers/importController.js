import * as importService from '../services/importService.js';
import { success } from '../utils/apiResponse.js';

/**
 * Import controller (Phase 4). Thin — scheduling/entity logic lives in
 * importService. All endpoints are COORDINATOR-only (route layer).
 */

export async function importStudents(req, res, next) {
  return importHandler(req, res, next, 'students');
}

export async function importStaff(req, res, next) {
  return importHandler(req, res, next, 'staff');
}

async function importHandler(req, res, next, type) {
  try {
    const dryRun = req.body?.dryRun === 'true' || req.body?.dryRun === true;
    const result = await importService.runImport({
      type,
      file: req.file,
      userId: req.user.id,
      user: req.user,
      req,
      dryRun,
    });
    return success(res, {
      status: 200,
      message: dryRun ? 'Dry-run completed. No accounts were created.' : 'Import completed',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function listJobs(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const data = await importService.listJobs({ userId: req.user.id, page, limit });
    return success(res, { status: 200, message: 'Import jobs', data });
  } catch (err) {
    return next(err);
  }
}

export async function getJob(req, res, next) {
  try {
    const data = await importService.getJob({ jobId: req.params.id, userId: req.user.id });
    return success(res, { status: 200, message: 'Import job', data });
  } catch (err) {
    return next(err);
  }
}

export async function downloadTemplate(req, res, next) {
  try {
    const csv = importService.templateCsv(req.params.type);
    if (!csv) {
      return res.status(404).json({ success: false, code: 'NOT_FOUND', message: 'Template not found', errors: [] });
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="import-${req.params.type}-template.csv"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(`\uFEFF${csv}`);
  } catch (err) {
    return next(err);
  }
}

export default { importStudents, importStaff, listJobs, getJob, downloadTemplate };