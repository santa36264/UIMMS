import { Router } from 'express';
import { healthCheck } from '../../controllers/healthController.js';
import authRoutes from './authRoutes.js';
import organizationRoutes from './organizationRoutes.js';
import companySupervisorRoutes from './companySupervisorRoutes.js';
import placementRequestRoutes from './placementRequestRoutes.js';
import placementRoutes from './placementRoutes.js';
import supportLetterRoutes, { workflowRouter as supportLetterWorkflowRoutes } from './supportLetterRoutes.js';
import { acceptancePlacementRouter, acceptanceListRouter } from './acceptanceRoutes.js';
import { supervisorAssignmentRouter, studentSupervisorRouter } from './supervisorAssignmentRoutes.js';
import hodProfileRoutes from './hodProfileRoutes.js';
import dailyActivityRoutes from './dailyActivityRoutes.js';
import weeklyReportRoutes from './weeklyReportRoutes.js';
import supervisionVisitRoutes from './supervisionVisitRoutes.js';
import attendanceRoutes from './attendanceRoutes.js';
import internshipProgressRoutes from './internshipProgressRoutes.js';
import { templateRouter as evaluationTemplateRoutes, evaluationRouter as evaluationRoutes } from './evaluationRoutes.js';
import defenseRoutes from './defenseRoutes.js';
import { finalResultRouter, placementFinalResultRouter } from './finalResultRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import userRoutes from './userRoutes.js';
import documentRoutes from './documentRoutes.js';
import placementDocumentRoutes from './placementDocumentRoutes.js';
import { placementFinalReportRouter, finalReportRouter } from './finalReportRoutes.js';
import gradeConfigRoutes from './gradeConfigRoutes.js';
import opportunityRoutes from './opportunityRoutes.js';
import catalogRoutes from './catalogRoutes.js';
import departmentRoutes from './departmentRoutes.js';
import analyticsRoutes from './analyticsRoutes.js';
import auditLogRoutes from './auditLogRoutes.js';
import magicLinkRoutes from './magicLinkRoutes.js';
import exportRoutes from './exportRoutes.js';
import importRoutes from './importRoutes.js';
import publicRoutes from './publicRoutes.js';
import internshipConfigRoutes from './internshipConfigRoutes.js';
import progressReportRoutes from './progressReportRoutes.js';
import clearanceRoutes from './clearanceRoutes.js';
import brandingConfigRoutes from './brandingConfigRoutes.js';
import referenceNumberRoutes from './referenceNumberRoutes.js';
import studentRoutes from './studentRoutes.js';
import academicSupervisorRoutes from './academicSupervisorRoutes.js';
import internshipPeriodRoutes from './internshipPeriodRoutes.js';
import {
  academicYearAliasRouter,
  semesterAliasRouter,
} from './catalogAliasRoutes.js';

const router = Router();

// Version prefix is applied at mount time: /api/v1/health
router.get('/health', healthCheck);

// Stage 07 security foundation: authentication endpoints (/api/v1/auth/*)
router.use('/auth', authRoutes);

// Stage 08 — Organization & Placement Request Foundation
router.use('/organizations', organizationRoutes);
router.use('/company-supervisors', companySupervisorRoutes);
router.use('/placement-requests', placementRequestRoutes);

// Stage 10 — Company Acceptance & Placement Activation
// acceptanceListRouter MUST be mounted before /placements/:id so that
// '/placements/acceptance-submissions' is not captured by placement GET /:id.
router.use('/placements/acceptance-submissions', acceptanceListRouter);

// Stage 09 — Placement Lifecycle & Support Letters
router.use('/placements', placementRoutes);
// Support-letter sub-routes nested under /placements/:id/support-letter
router.use('/placements/:id/support-letter', supportLetterRoutes);
// Support-letter workflow actions at /support-letters/:letterId/... (Task #2)
router.use('/support-letters', supportLetterWorkflowRoutes);

// Stage 10 — nested acceptance routes under /placements/:id/acceptance
router.use('/placements/:id/acceptance', acceptancePlacementRouter);

// Stage 11 — Academic Supervisor Assignment & Workload Management
// Nested student view MUST be mounted under /placements/:id AFTER the
// placement router so /placements/:id stays the placement scope.
router.use('/supervisor-assignments', supervisorAssignmentRouter);
router.use('/placements/:id/supervisor-assignment', studentSupervisorRouter);

// Stage 11 FIX — HOD Profile management (Coordinator-only)
router.use('/hod-profiles', hodProfileRoutes);

// Option A — Academic Supervisor management (COORDINATOR + HOD, dept-scoped for HOD)
router.use('/academic-supervisors', academicSupervisorRoutes);

// Stage 12 — Internship Progress Monitoring & Digital Logbook
router.use('/daily-activities', dailyActivityRoutes);
router.use('/weekly-reports', weeklyReportRoutes);
router.use('/supervision-visits', supervisionVisitRoutes);
router.use('/attendance', attendanceRoutes);
router.use('/internship-progress', internshipProgressRoutes);

// Stage 13 — Evaluation Management & Digital Assessment
router.use('/evaluation-templates', evaluationTemplateRoutes);
router.use('/evaluations', evaluationRoutes);

// Stage 14 — Defense Management & Digital Defense Assessment
router.use('/defense-sessions', defenseRoutes);

// Stage 15 — Final Grade Aggregation & Final Results
// Nested placement sub-routes mounted AFTER /placements (see Stage 09/10 note).
router.use('/final-results', finalResultRouter);
router.use('/placements/:id/final-result', placementFinalResultRouter);

// Stage 16 — Notifications & Communication (in-app, own-scoped only)
router.use('/notifications', notificationRoutes);

// Public endpoints — no authentication required, rate-limited
router.use('/public', publicRoutes);

// Future modules will be mounted here as they are implemented:
router.use('/users', userRoutes);

// Master Fixation — placement-scoped documents + document review/download
router.use('/documents', documentRoutes);
router.use('/placements/:id/documents', placementDocumentRoutes);

// Master Fixation — final report workflow (placement-scoped)
router.use('/placements/:id/final-report', placementFinalReportRouter);
router.use('/final-reports', finalReportRouter);

// Master Fixation — grade configuration management (GRADE_CONFIG_MANAGE)
router.use('/grade-configurations', gradeConfigRoutes);

// Master Fixation — internship opportunities (browse + manage)
router.use('/opportunities', opportunityRoutes);

// Master Fixation — read-only catalogs (departments / years / semesters)
router.use('/catalogs', catalogRoutes);
// Phase A — department CRUD (reads open, writes COORDINATOR+DEPARTMENT_MANAGE)
router.use('/departments', departmentRoutes);
// Stage 05 contract alias routes — same handlers, flat paths
router.use('/academic-years', academicYearAliasRouter);
router.use('/semesters', semesterAliasRouter);
// Phase 1 — Internship Period Management (for multi-year data filtering)
router.use('/internship-periods', internshipPeriodRoutes);

// Master Fixation — analytics (COORDINATOR / HOD, HOD dept-scoped)
router.use('/analytics', analyticsRoutes);

// Master Fixation — audit log read (AUDIT_VIEW; HOD dept-scoped)
router.use('/audit-logs', auditLogRoutes);

// Master Fixation — company evaluation magic-link tokens (POST generate)
router.use('/placements', magicLinkRoutes);

// Phase 3 — data export (CSV downloads; COORDINATOR / HOD, HOD dept-scoped)
router.use('/exports', exportRoutes);

// Phase 4 — bulk onboarding (COORDINATOR-only; CSV import engine)
router.use('/import', importRoutes);

// Phase E — Internship Configuration
router.use('/internship-configurations', internshipConfigRoutes);

// Phase F — Monthly/Milestone Progress Reports
router.use('/progress-reports', progressReportRoutes); // Standalone route for list/get
router.use('/placements/:placementId/progress-reports', progressReportRoutes); // Nested route for create/update

// Phase G — University Branding Configuration
router.use('/branding-config', brandingConfigRoutes);

// Task #3 — Reference Number Sequencing (admin only)
router.use('/reference-numbers', referenceNumberRoutes);

// Student management (HOD own-dept + Coordinator)
router.use('/students', studentRoutes);

// Phase I — Clearance Workflow (nested under placement)
router.use('/placements/:placementId/clearance', clearanceRoutes);

export default router;