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
 * POST /import/students   COORDINATOR or HOD (HOD dept auto-locked server-side)
 * POST /import/staff      COORDINATOR only   (staff spans departments)
 * GET  /import/jobs                COORDINATOR | HOD
 * GET  /import/jobs/:id            COORDINATOR | HOD (creator only)
 * GET  /import/templates/:type     COORDINATOR | HOD
 */
const router = Router();

const coordinatorOnly = [
  authenticateRequest,
  requireRole('COORDINATOR'),
  requirePermission(Permissions.IMPORT),
];

// Students: HOD can import for own dept; Coordinator can import university-wide
const studentsImport = [
  authenticateRequest,
  requireRole('COORDINATOR', 'HOD'),
];

router.post('/students', ...studentsImport, uploadLimiter, uploadImportFile, importController.importStudents);
// Staff: HOD can import academic advisors for their own dept (dept auto-locked server-side)
router.post('/staff',    authenticateRequest, requireRole('COORDINATOR', 'HOD'), uploadLimiter, uploadImportFile, importController.importStaff);
router.get('/jobs',            authenticateRequest, requireRole('COORDINATOR', 'HOD'), importController.listJobs);
router.get('/jobs/:id',        authenticateRequest, requireRole('COORDINATOR', 'HOD'), importController.getJob);
router.get('/templates/:type', authenticateRequest, requireRole('COORDINATOR', 'HOD'), importController.downloadTemplate);

export default router;