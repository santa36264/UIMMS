import { Router } from 'express';
import * as importController from '../../controllers/importController.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { requireRole, requirePermission } from '../../middleware/authorize.js';
import { uploadLimiter } from '../../middleware/rateLimiter.js';
import { uploadImportFile } from '../../middleware/importUpload.js';
import { Permissions } from '../../auth/permissions.js';

/**
 * /api/v1/import
 *
 * POST /import/students            COORDINATOR   multipart (file, dryRun?)
 * POST /import/staff               COORDINATOR   multipart (file, dryRun?)
 * GET  /import/jobs                COORDINATOR   list own jobs (pagination)
 * GET  /import/jobs/:id            COORDINATOR   full row report (creator only)
 * GET  /import/templates/:type     COORDINATOR   CSV template download
 */
const router = Router();

const coordinatorOnly = [authenticateRequest, requireRole('COORDINATOR'), requirePermission(Permissions.IMPORT)];

router.post('/students', ...coordinatorOnly, uploadLimiter, uploadImportFile, importController.importStudents);
router.post('/staff', ...coordinatorOnly, uploadLimiter, uploadImportFile, importController.importStaff);
router.get('/jobs', ...coordinatorOnly, importController.listJobs);
router.get('/jobs/:id', ...coordinatorOnly, importController.getJob);
router.get('/templates/:type', ...coordinatorOnly, importController.downloadTemplate);

export default router;