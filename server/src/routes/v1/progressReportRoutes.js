import { Router } from 'express';
import * as ctrl from '../../controllers/progressReportController.js';
import { validate } from '../../middleware/validate.js';
import { authenticateRequest } from '../../middleware/authenticate.js';
import { z } from 'zod';

const uuid = z.string().uuid();
const placementParams = z.object({ placementId: uuid }).strict();
const reportParams    = z.object({ placementId: uuid, id: uuid }).strict();

const listSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['DRAFT','SUBMITTED','REVIEWED','APPROVED','RETURNED']).optional(),
  reportType: z.enum(['MONTHLY','MILESTONE']).optional(),
  sortBy: z.enum(['periodStartDate','monthNumber','status','createdAt']).default('periodStartDate'),
  sortOrder: z.enum(['asc','desc']).default('asc'),
}).strict();

const createSchema = z.object({
  reportType:      z.enum(['MONTHLY','MILESTONE']).default('MONTHLY'),
  monthNumber:     z.coerce.number().int().min(1).optional(),
  milestoneLabel:  z.string().trim().max(100).optional(),
  periodStartDate: z.string().date(),
  periodEndDate:   z.string().date(),
  summary:         z.string().trim().min(1),
  achievements:    z.string().trim().optional(),
  challenges:      z.string().trim().optional(),
  learningOutcomes: z.string().trim().optional(),
  hoursWorked:     z.number().positive().optional(),
}).strict();

const updateSchema = createSchema.partial().omit({ reportType: true });
const returnSchema = z.object({ reason: z.string().trim().min(3).max(1000) }).strict();
const scheduleQuery = z.object({ startDate: z.string().date(), endDate: z.string().date() }).strict();

/**
 * Progress Report routes (Phase F — Monthly/Milestone).
 *
 * All nested under /placements/:placementId/progress-reports
 *
 * GET    /                    role-scoped list
 * GET    /schedule            query: startDate, endDate → expected schedule
 * GET    /:id                 get one
 * POST   /                    STUDENT (own placement, ACTIVE)
 * PATCH  /:id                 STUDENT (own DRAFT/RETURNED)
 * POST   /:id/submit          STUDENT
 * POST   /:id/approve         ACADEMIC_SUPERVISOR / COORDINATOR / HOD
 * POST   /:id/return          ACADEMIC_SUPERVISOR / COORDINATOR / HOD
 * POST   /:id/mentor-sign     ACADEMIC_SUPERVISOR / COORDINATOR / HOD
 */
const router = Router({ mergeParams: true });
router.use(authenticateRequest);

router.get('/', validate(listSchema, 'query'), ctrl.list);
router.get('/schedule', validate(scheduleQuery, 'query'), ctrl.schedule);
router.get('/:id', validate(reportParams, 'params'), ctrl.getById);
router.post('/', validate(placementParams, 'params'), validate(createSchema), ctrl.create);
router.patch('/:id', validate(reportParams, 'params'), validate(updateSchema), ctrl.update);
router.post('/:id/submit',     validate(reportParams, 'params'), ctrl.submit);
router.post('/:id/approve',    validate(reportParams, 'params'), ctrl.approve);
router.post('/:id/return',     validate(reportParams, 'params'), validate(returnSchema), ctrl.returnReport);
router.post('/:id/mentor-sign', validate(reportParams, 'params'), ctrl.mentorSignOff);

export default router;
