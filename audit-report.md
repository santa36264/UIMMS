# UIMMS — System-fix.md Implementation Impact & Audit Report

Generated after full inspection of: Prisma schema, migrations, server routes/controllers/services/validators/auth/permissions, frontend routes/features/components/stores/offline code, tests, and docs.

---

## Audit Methodology

Files inspected:
- `server/prisma/schema.prisma` (37 models, 17 enums)
- `server/prisma/migrations/` (7 migrations)
- `server/prisma/seed.js`
- All 30 route files in `server/src/routes/v1/`
- All 30 service files in `server/src/services/`
- All 26 validator files in `server/src/validators/`
- All controllers, middleware, auth/, utils/, config/
- All 30 client feature folders
- `client/src/stores/` (5 stores)
- `client/src/offline/` (idb.js, dailyActivityQueue.js)
- `client/src/components/` (42 components)
- `server/tests/` (11 smoke test files)
- `docs/implementation/` (11 docs)

---

## Impact Matrix

---

### REQ-01: Coordinator MUST be able to CREATE and manage departments

**System-fix §6** — Coordinator creates/updates/activates/deactivates departments.

- **Status: MISSING**
- **Current:** `Department` model exists with `id, name, code, description, isActive`. The catalog service only exposes `GET /departments` (read-only). No `POST /departments` or `PATCH /departments/:id` endpoints exist anywhere. The `catalogRoutes.js` file has NO write operations.
- **Database impact:** NO schema change needed. `Department` model already has all required fields (`name`, `code`, `description`, `isActive`). Need to add `createdByUserId` field for audit trail (optional but recommended).
- **Backend/API impact:** New `departmentRoutes.js`, `departmentController.js`, `departmentService.js`, `departmentValidators.js`. New endpoints: `POST /departments`, `PATCH /departments/:id`, `PATCH /departments/:id/status`. Extend `catalogRoutes.js` or create separate `departmentRoutes.js`.
- **Frontend impact:** New `features/departments/` folder with `DepartmentsPage.jsx`, `DepartmentDetailPage.jsx`, form modals. Add to Coordinator sidebar under People group.
- **Security/auth impact:** COORDINATOR only for write operations. `requirePermission(DEPARTMENT_MANAGE)` — new permission needed. Read remains AUTHENTICATED. HOD must NOT be able to write departments.
- **Testing impact:** New tests for create, update, deactivate. Cross-role test: HOD attempts create → 403.
- **Recommended order:** A (first, foundational)

---

### REQ-02: HOD is strictly restricted to their own department

**System-fix §7, §8**

- **Status: PARTIAL**
- **Current:** `HodProfile` exists with `departmentId`. `assertHodDepartmentScope()` is implemented in `supervisorAssignmentService.js` and called for approve/reject/adjust (lines 262, 445, 522, 566). Analytics service also has HOD scoping. HOWEVER: not every module that should be department-scoped has been verified. Specifically: placement listings for HOD, attendance for HOD, weekly report listings for HOD, evaluation listings for HOD, final results for HOD, document access for HOD.
- **Database impact:** None.
- **Backend/API impact:** Audit every service's HOD branch to confirm `assertHodDepartmentScope` is called before returning or modifying data. Need systematic verification of: `placementService`, `attendanceService`, `weeklyReportService`, `evaluationService`, `finalResultService`, `documentService`, `dailyActivityService`.
- **Frontend impact:** None structural — the frontend already filters by role.
- **Security/auth impact:** HIGH priority. Must never trust client `departmentId`. All HOD queries derive dept from `HodProfile.departmentId` server-side.
- **Testing impact:** Cross-department IDOR tests for every HOD-accessible module.
- **Recommended order:** A (verify during department management implementation)

---

### REQ-03: HOD can also be Academic Supervisor (multi-role)

**System-fix §4, §5**

- **Status: PARTIAL**
- **Current:** `UserRoleAssignment` is a many-to-many join table (`userId`, `roleId`). The architecture supports multiple roles. `AcademicSupervisorProfile` is a separate model from `HodProfile`, both linked 1:1 to `User`. Technically, a user CAN have both `HOD` and `ACADEMIC_SUPERVISOR` in `UserRoleAssignment`. HOWEVER: no HOD creation flow supports adding ACADEMIC_SUPERVISOR role simultaneously, no frontend role switcher exists, and there is no test for dual-role behavior.
- **Database impact:** None for the schema. The multi-role infrastructure already exists.
- **Backend/API impact:** `hodProfileService.js` create flow needs to support optionally creating an `AcademicSupervisorProfile` for the same user when creating a HOD who is also a supervisor. Ensure authorization middleware handles dual-role users correctly.
- **Frontend impact:** NEW: Role switcher UI component in Header. When `user.roles.length > 1`, show a dropdown to select active view. The selected role drives nav and UI only — backend remains authoritative. `uiStore.js` should track `activeRole`.
- **Security/auth impact:** Backend MUST NOT derive authorization from the frontend-selected role. Every endpoint still validates the token roles from the database. The role switcher is purely UX.
- **Testing impact:** Test: HOD+AS user calling an AS endpoint (supervision visit) should work. HOD+AS user calling HOD-approve endpoint for another department should still fail.
- **Recommended order:** B

---

### REQ-04: Frontend role switcher

**System-fix §47**

- **Status: MISSING**
- **Current:** No role switcher exists. `config/nav.jsx` renders nav based on `user.roles` (all roles combined). No `activeRole` in `uiStore.js`.
- **Database impact:** None.
- **Backend/API impact:** None (backend ignores selected role).
- **Frontend impact:** Add `activeRole` state to `uiStore.js`. Add role switcher dropdown in `Header.jsx`. Modify `NavItemsForRoles()` in `nav.jsx` to accept an `activeRole` and filter nav accordingly. Modify `RequireRole` guard to check against `activeRole` for UI access (UX only — backend remains authoritative).
- **Security/auth impact:** LOW — purely UX. Backend never reads the selected role from the client.
- **Testing impact:** Test that switching roles changes nav but does NOT change what the server returns.
- **Recommended order:** B (after multi-role HOD setup)

---

### REQ-05: Student institutional onboarding via CSV/XLSX bulk import

**System-fix §9, §11**

- **Status: MISSING**
- **Current:** No import routes, no import service, no import validators. The `multer` package IS in `server/package.json`. No frontend import pages. Students have no registration flow at all — accounts are assumed to be pre-created.
- **Database impact:** New model needed: `ImportJob` (to track import runs — entity type, status, total/created/warnings/rejected rows, actor, timestamp, errors). No structural change to `User` or `StudentProfile`.
- **Backend/API impact:** New reusable import framework:
  - `importService.js` (generic row processor)
  - `studentImportService.js` (student-specific validation, creation)
  - `importRoutes.js` (`POST /import/students`, `POST /import/academic-supervisors`, `POST /import/preview/students`)
  - `importController.js`
  - CSV parser dependency needed: `csv-parse` or `papaparse` (server-side)
  - XLSX parser: `xlsx` or `exceljs`
  - Activation mechanism: temporary password + forced change OR activation link
- **Frontend impact:** New `features/import/` folder with guided multi-step import wizard (template download → upload → validate → preview → confirm → result). Add to Coordinator and HOD sidebar.
- **Security/auth impact:** COORDINATOR can import across departments. HOD can import only their own department (server enforces via `HodProfile.departmentId`). File validation: allowlist MIME types (CSV, XLSX only). Formula injection prevention on export side. No plaintext passwords in import files.
- **Testing impact:** Valid import, duplicate studentId, missing required field, cross-department manipulation by HOD, wrong file type, oversized file.
- **Recommended order:** C

---

### REQ-06: Academic supervisor / staff bulk import

**System-fix §10, §11**

- **Status: MISSING**
- **Current:** Same as REQ-05 — no import infrastructure.
- **Database impact:** Same `ImportJob` model covers this.
- **Backend/API impact:** `academicSupervisorImportService.js`. Endpoint: `POST /import/academic-supervisors`. Uses same reusable framework as student import.
- **Frontend impact:** Same import wizard with entity = "Academic Supervisor".
- **Security/auth impact:** HOD imports only their own department. Coordinator imports university-wide.
- **Testing impact:** Same categories as student import.
- **Recommended order:** C (same phase as student import)

---

### REQ-07: Excel / CSV export

**System-fix §12**

- **Status: MISSING**
- **Current:** `GET /audit-logs/export` returns CSV — this is the ONLY export endpoint. No general student roster, placement, grade, or attendance exports exist.
- **Database impact:** New `ExportRecord` model (optional — for audit of sensitive exports).
- **Backend/API impact:** New export endpoints:
  - `GET /export/students` — student roster (HOD: own dept only)
  - `GET /export/placements` — placement list with statuses
  - `GET /export/attendance` — attendance per placement
  - `GET /export/final-results` — grade sheet (CSV/XLSX)
  - Reusable `exportService.js` using `exceljs`
- **Frontend impact:** "Export" buttons on relevant list pages (Students, Placements, Final Results, Attendance). Coordinator and HOD only see export buttons on pages they can access.
- **Security/auth impact:** HOD exports department-scoped only. Audit all exports. Formula injection prevention (`=CMD` prefix stripping).
- **Testing impact:** HOD cross-dept export → 403. Coordinator export → 200 with correct scope.
- **Recommended order:** J

---

### REQ-08: Password change

**System-fix §20**

- **Status: MISSING**
- **Current:** `PATCH /users/me` only accepts `firstName`, `lastName`, `phone`. No password change endpoint. `password.js` has `verifyPassword()` and `hashPassword()` utilities ready. No `POST /users/me/change-password` route exists.
- **Database impact:** None.
- **Backend/API impact:** New endpoint: `POST /users/me/change-password`. Body: `{ currentPassword, newPassword, confirmPassword }`. Service: verify current password via Argon2id, validate new password strength, hash, update `User.passwordHash`, revoke all refresh sessions (call `revokeAllForUser`), write audit log `PASSWORD_CHANGE`.
- **Frontend impact:** Add "Change Password" section to `ProfilePage.jsx` with a form (current password, new password, confirm). On success, force logout (sessions invalidated).
- **Security/auth impact:** HIGH. Must verify current password. Must revoke sessions. Must audit. Must not expose password in response. Must not allow reuse detection unless policy confirms.
- **Testing impact:** Wrong current password → 401. Weak new password → 422. Successful change → sessions revoked.
- **Recommended order:** D

---

### REQ-09: Forgot password / account recovery

**System-fix §21**

- **Status: MISSING**
- **Current:** No recovery flow, no recovery token model, no `/auth/forgot-password` or `/auth/reset-password` endpoints. `LoginPage.jsx` has a static `/forgot-password` route comment in old router but no page.
- **Database impact:** New model: `PasswordRecoveryToken` (`id`, `userId`, `tokenHash` unique, `expiresAt`, `usedAt`, `createdAt`). Token stored as SHA-256 hash only.
- **Backend/API impact:** New endpoints:
  - `POST /auth/forgot-password` — identify account, generate token, send (or log in dev), return generic message
  - `POST /auth/reset-password` — verify token, set new password, invalidate token, revoke sessions
  - No account enumeration in responses
- **Frontend impact:** New `ForgotPasswordPage.jsx`, `ResetPasswordPage.jsx`. Add `/forgot-password` and `/reset-password` routes (public). Link from `LoginPage.jsx`.
- **Security/auth impact:** HIGH. Token: cryptographically random, short-lived (1h), single-use, stored hashed. No account existence leak. Rate limiting on forgot-password endpoint. Email delivery abstracted (if Nodemailer not configured, log token in dev only).
- **Testing impact:** Unknown email → generic 200 (no enumeration). Valid token → password reset. Expired token → 400. Used token → 400.
- **Recommended order:** D

---

### REQ-10: Profile photo

**System-fix §22**

- **Status: MISSING**
- **Current:** `User` model has no `profilePhotoPath` or equivalent field. `ProfilePage.jsx` shows initials avatar. `storageProvider.js` exists and supports MIME allowlist + UUID filenames — can be reused.
- **Database impact:** Add `profilePhotoPath String? @db.VarChar(500)` to `User` model. New migration needed.
- **Backend/API impact:** New endpoint: `POST /users/me/photo` (multipart, MIME: image/jpeg, image/png only, max 2MB). `DELETE /users/me/photo`. Extend `GET /users/me` response to include photo URL. Use existing `storageProvider`.
- **Frontend impact:** In `ProfilePage.jsx`: show photo if exists (fallback to initials). Upload button with `<input type=file>`. Delete button if photo exists.
- **Security/auth impact:** Image-only MIME allowlist. Size limit. Generated safe filename. Access control: photo accessible via authorized endpoint only (or a configurable public path for display). Audit photo change.
- **Testing impact:** Valid JPG → success. Invalid MIME → 422. Too large → 413. Delete → photo removed.
- **Recommended order:** D

---

### REQ-11: Flexible internship duration (no hard-coding)

**System-fix §13**

- **Status: COMPLETE**
- **Current:** `Placement` model has `startDate`, `expectedEndDate`, `actualEndDate`. No global duration constant is hard-coded in the server (confirmed: no `45` duration constant in services). `options.js` in the client does NOT assume 45 days. Progress calculation in `internshipProgressService.js` uses placement dates.
- **Database impact:** None.
- **Backend/API impact:** None — already correct.
- **Frontend impact:** None — already correct.
- **Security/auth impact:** None.
- **Testing impact:** Verify no hard-coded duration constant exists (confirmed MISSING via search).
- **Recommended order:** Already done. No action needed.

---

### REQ-12: Internship configuration (configurable program rules)

**System-fix §14**

- **Status: MISSING**
- **Current:** No `InternshipConfiguration` or `InternshipProgramConfig` model exists. Grade configuration exists (`GradeConfiguration`) for weights. Required report types, reporting frequency, required documents, duration rules, and clearance requirements are not configurable.
- **Database impact:** New model: `InternshipConfiguration` with fields: `departmentId` (optional — can be university-wide), `academicYearId` (optional), `name`, `description`, `reportingFrequency` (DAILY/WEEKLY/MONTHLY/MILESTONE/ALL), `requiredReportTypes` (JSON or flags), `requiredDocuments` (JSON), `clearanceRequirements` (JSON), `isActive`, `effectiveFrom`, `effectiveTo`, `createdByUserId`, timestamps.
- **Backend/API impact:** New CRUD endpoints: `POST/GET/PATCH /internship-configurations`. COORDINATOR can manage. HOD reads own department config.
- **Frontend impact:** New `features/internshipConfigurations/` — management page for Coordinator, read-only view for HOD.
- **Security/auth impact:** COORDINATOR creates/manages. HOD reads own department config only.
- **Testing impact:** Create config, retrieve for department, verify placement picks up correct config.
- **Recommended order:** E

---

### REQ-13: Daily logbook

**System-fix §16**

- **Status: COMPLETE**
- **Current:** `DailyActivity` model exists with `placementId`, `activityDate`, `weekNumber`, `activities`, `skillsCompetencies`, `challenges`, `studentReflection`, `status`, `submittedAt`, `reviewedAt`, `reviewedByUserId`. Routes: `GET/POST/PATCH/DELETE /daily-activities`. Offline queue: `idb.js` + `dailyActivityQueue.js` with `LOCAL_DRAFT/QUEUED/SYNCING/SYNCED/FAILED` states. `LogbookPage.jsx` exists. `syncStore.js` exists.
- **Database impact:** None.
- **Backend/API impact:** None — complete.
- **Frontend impact:** Minor: `OfflineBanner.jsx` exists. `LogbookPage.jsx` exists. Sync integration exists.
- **Recommended order:** Already done.

---

### REQ-14: Weekly reports

**System-fix §17**

- **Status: COMPLETE**
- **Current:** `WeeklyReport` model: `placementId`, `weekNumber`, `weekStartDate`, `weekEndDate`, `summary`, `learningOutcomes`, `challenges`, `studentReflection`, `status` (DRAFT/SUBMITTED/COMPANY_REVIEW/APPROVED/RETURNED), `reviewedByUserId`, `rejectionReason`. Unique `(placementId, weekNumber)`. Full route suite: submit/approve/return. `WeeklyReportsPage.jsx` exists.
- **Database impact:** None.
- **Backend/API impact:** None — complete.
- **Recommended order:** Already done.

---

### REQ-15: Monthly / milestone reports

**System-fix §15, §18**

- **Status: MISSING**
- **Current:** No `MonthlyReport`, `MilestoneReport`, or equivalent model. No route, service, or frontend page for monthly/milestone reports. The `FinalReport` model only covers the final submission, not intermediate monthly milestones.
- **Database impact:** New model: `ProgressReport` (unified type — covers MONTHLY and MILESTONE) with fields: `id`, `placementId`, `reportType` (MONTHLY|MILESTONE), `monthNumber` (for MONTHLY) or `milestoneLabel` (for MILESTONE), `periodStartDate`, `periodEndDate`, `summary`, `achievements`, `challenges`, `learningOutcomes`, `hoursWorked` (optional), `status` (DRAFT/SUBMITTED/REVIEWED/APPROVED/RETURNED), `submittedAt`, `reviewedAt`, `reviewedByUserId`, `rejectionReason`, `mentorSignedAt`, `mentorUserId`, timestamps. Unique constraint: `(placementId, reportType, monthNumber)` for MONTHLY type.
- **Backend/API impact:** New `progressReportService.js`, `progressReportController.js`, `progressReportRoutes.js`, `progressReportValidators.js`. Endpoints: `GET/POST /progress-reports`, `POST /progress-reports/:id/submit`, `POST /progress-reports/:id/approve`, `POST /progress-reports/:id/return`.
- **Frontend impact:** New `features/progressReports/` folder. Student sees monthly report list and form. Academic supervisor reviews. Company supervisor (mentor) can sign off per Appendix V workflow.
- **Security/auth impact:** Student creates own reports only. AS reviews assigned placements only. HOD reads own dept.
- **Testing impact:** Create monthly report, submit, academic supervisor reviews, duplicate month → 409.
- **Recommended order:** F

---

### REQ-16: Report schedule generation

**System-fix §57**

- **Status: MISSING**
- **Current:** No schedule generation. Weekly reports are created manually by students on any week number.
- **Database impact:** May use `InternshipConfiguration` (REQ-12) to determine frequency. No separate `ReportSchedule` model needed initially — schedules can be computed from placement dates + config.
- **Backend/API impact:** New utility `reportScheduleService.js` — given placement `startDate`, `endDate`, and configured frequency, returns list of expected report milestones. Used by progress summary and dashboard.
- **Frontend impact:** Show expected report schedule on student dashboard and `MyPlacementPage.jsx`.
- **Security/auth impact:** None special.
- **Recommended order:** F (after REQ-15)

---

### REQ-17: Evaluation system — confirmed weights from Appendix III

**System-fix §37; Physical document Appendix III**

- **Status: PARTIAL**
- **Current:** `EvaluationTemplate` and `EvaluationCriterion` models exist. Seed data creates a company template with 4 criteria (Technical Skills 25, Communication 25, Problem Solving 25, Professionalism 25 — total 100) and an academic template with minimal criteria. HOWEVER, these do NOT match the confirmed Appendix III rubric:
  - Confirmed General Performance criteria: Punctuality (5%), Reliability (5%), Independence (5%), Communication skills (5%), Professionalism (5%) = 25 total
  - Confirmed Personal Skills: Accuracy (5%), Speed of work (5%), Engagement (3%), Do you need him for your work (5%), Cooperation with colleagues (7%) = 25 total
  - Confirmed Professional Skills: Technical skills (5%), Organizational skills (5%), Support of project tasks (5%), Responsibility/task fulfillment (15%), Quality as team member (20%) = 50 total
  - Total = 100%
- **Database impact:** The evaluation template structure can represent this. Seed data needs updating. Existing deployed templates in the DB will need manual update or a migration/re-seed.
- **Backend/API impact:** Update `seed.js` to create the confirmed Appendix III criteria. Score validation (score ≤ maxScore) already exists server-side. No code changes needed — purely data.
- **Frontend impact:** None — the system reads criteria from the database dynamically.
- **Security/auth impact:** None.
- **Testing impact:** Verify that after seed update, evaluation form shows the correct 10 criteria.
- **Recommended order:** A (update seed early, before testing)

---

### REQ-18: Official university documents (branding, reference numbers, signature, stamp)

**System-fix §23, §24, §25, §26, §27, §28**

- **Status: MISSING**
- **Current:** `SupportLetter` has `letterNumber` (unique string) and `qrToken`. No branding configuration model. No signature or stamp workflow. `pdfService.js` exists in `server/src/utils/` and is used for support letter PDF generation, but it uses hardcoded placeholder branding (no configuration system). No `referenceNumberPrefix` or sequencing system.
- **Database impact:** New model: `UniversityBrandingConfig` (`id`, `universityName`, `collegeName`, `departmentDefault`, `address`, `phone`, `email`, `logoFilePath`, `stampFilePath`, `authorizedSignatureFilePath`, `referencePrefix`, `referenceStartNumber`, `createdByUserId`, `isActive`, timestamps). New model: `OfficialDocumentSignature` (`id`, `documentId`, `documentType`, `authorizedByUserId`, `signatureType` (AUTHORIZED_SIGNATURE|STAMP|DIGITAL), `signedAt`, `revoked`, timestamps).
- **Backend/API impact:** New `brandingConfigService.js` + routes. Extend `supportLetterService.js` to use branding config when generating PDF. Reference number format: configurable prefix + sequential counter with DB-level uniqueness.
- **Frontend impact:** New `features/brandingConfig/` for Coordinator (upload logo, configure name/address, set reference prefix). In existing document views: show reference number, signature status, stamp status.
- **Security/auth impact:** Only COORDINATOR manages branding config. Logo/stamp files stored outside public webroot, served via authorized endpoint. Historical documents preserve their issued branding version.
- **Testing impact:** Generate letter → uses configured branding. Change branding → old letters still show original branding.
- **Recommended order:** G

---

### REQ-19: Support letter workflow (full approval/signing/QR)

**System-fix §27, §41**

- **Status: PARTIAL**
- **Current:** `SupportLetter` model: `placementId` (unique), `letterNumber` (unique), `issueDate`, `qrToken` (unique opaque), `status` (String). `pdfService.js` generates a PDF. Public verification endpoint exists: `GET /public/support-letters/:code`. QR token is opaque and random. HOWEVER: no approval/signing/stamping state machine in the model (status is a plain String with no enum), no signature/stamp tracking, no branding configuration, no official reference number sequencing system.
- **Database impact:** Add `SupportLetter.approvedByUserId`, `approvedAt`, `signedByUserId`, `signedAt`, `stampedAt`, `issuedAt` fields. Or use the `OfficialDocumentSignature` model from REQ-18. Migrate `status` from plain String to a proper lifecycle enum.
- **Backend/API impact:** Extend support letter service to support: GENERATED → APPROVED → SIGNED → STAMPED → ISSUED → REVOKED states. New action endpoints.
- **Frontend impact:** Extend `SupportLetterPage.jsx` to show full lifecycle status. Coordinator sees approval/sign/stamp actions.
- **Security/auth impact:** QR public verification already secure. Ensure new state actions have proper authorization.
- **Recommended order:** G (same phase as branding)

---

### REQ-20: Company acceptance letter (signed/stamped upload + verification)

**System-fix §29, §30, §52**

- **Status: PARTIAL**
- **Current:** Company acceptance workflow exists (Stages 10): submit → review → verify → activate. Document of type `ACCEPTANCE_LETTER` can be uploaded. HOWEVER: no explicit "signed/stamped document" field, no company stamp verification, no Mode B (digital signing), no document version history.
- **Database impact:** Add to acceptance record: `companySignedAt`, `companyStampVerified`, `companyOfficialName`, `companyOfficialPosition`, `stipendAgreed` (Boolean), `stipendAmount` (Decimal?), `stipendFrequency` (String?).
- **Backend/API impact:** Extend `acceptanceService.js` to capture company official details and stipend information (optional).
- **Frontend impact:** Add company official fields to acceptance submission form. Show stipend information where policy permits.
- **Security/auth impact:** No change to existing scope checks.
- **Recommended order:** H

---

### REQ-21: Stipend / allowance information

**System-fix §34**

- **Status: MISSING**
- **Current:** `InternshipOpportunity` has no stipend fields. Acceptance record has no stipend fields. No stipend information anywhere.
- **Database impact:** Add to `InternshipOpportunity`: `hasStipend Boolean @default(false)`, `stipendAmount Decimal?`, `stipendFrequency String? @db.VarChar(50)`, `stipendNotes String? @db.Text`. Also relevant to acceptance record (see REQ-20).
- **Backend/API impact:** Extend opportunity validators and service to accept stipend fields.
- **Frontend impact:** Add stipend fields to opportunity create/edit form (optional). Show in opportunity detail view.
- **Security/auth impact:** None special.
- **Recommended order:** H (combined with REQ-20 acceptance enhancements)

---

### REQ-22: Clearance workflow

**System-fix §33**

- **Status: MISSING**
- **Current:** `CLEARANCE_FORM` exists as a `DocumentType` enum value. No clearance model, no clearance service, no clearance routes. Documents of type `CLEARANCE_FORM` can be uploaded but there is no structured clearance workflow.
- **Database impact:** New model: `ClearanceRecord` (`id`, `placementId`, `type` (COMPANY|UNIVERSITY|DEPARTMENT), `status` (PENDING|CLEARED|REJECTED), `clearedByUserId`, `clearedAt`, `rejectionReason`, `notes`, timestamps). A placement may have multiple clearance records (one per type).
- **Backend/API impact:** New `clearanceService.js`, `clearanceController.js`, `clearanceRoutes.js`. Endpoints: `GET /placements/:id/clearance`, `POST /placements/:id/clearance`, `POST /placements/:id/clearance/:type/clear`, `POST /placements/:id/clearance/:type/reject`.
- **Frontend impact:** New `features/clearance/` folder. Student sees clearance status. Coordinator manages. Final completion gate depends on clearance.
- **Security/auth impact:** Department clearance: HOD for own dept. University clearance: COORDINATOR.
- **Testing impact:** Placement cannot complete without required clearances. HOD clears own dept only.
- **Recommended order:** I

---

### REQ-23: Document versioning / integrity

**System-fix §40**

- **Status: MISSING**
- **Current:** `Document` model has no versioning fields (`versionOf`, `version`, `replacedAt`). A document can only be UPLOADED/VERIFIED/REJECTED — no version chain. Official documents (SupportLetter) have no version history.
- **Database impact:** Add to `Document`: `version Int @default(1)`, `versionOfId String?` (self-relation to previous version), `replacedAt DateTime?`. Add `Document.versionOf Document?` and `Document.newerVersions Document[]` self-relation.
- **Backend/API impact:** When a document is resubmitted (rejection → new upload), create a new version linking to the old one instead of overwriting. Return version history via `GET /documents/:id/history`.
- **Frontend impact:** Show document version history where authorized. Coordinator sees all versions. Student sees their submissions.
- **Security/auth impact:** Old versions must remain accessible for audit purposes.
- **Recommended order:** G (same phase as document enhancements)

---

### REQ-24: QR verification

**System-fix §41**

- **Status: COMPLETE**
- **Current:** `SupportLetter.qrToken` is a unique, opaque, cryptographically random string. `GET /public/support-letters/:code` returns only safe verification information (status, reference, organization — no private data). Rate limiting applied. Token is SHA-safe.
- **Database impact:** None.
- **Backend/API impact:** None — complete.
- **Frontend impact:** `VerifyPage.jsx` exists and calls the public endpoint.
- **Recommended order:** Already done.

---

### REQ-25: Offline PWA (daily logbook)

**System-fix §35**

- **Status: COMPLETE**
- **Current:** `idb.js` provides IndexedDB wrapper. `dailyActivityQueue.js` manages queue with `LOCAL_DRAFT/QUEUED/SYNCING/SYNCED/FAILED` states. `syncStore.js` tracks connection status and sync lifecycle. `OfflineBanner.jsx` shows online/offline state. Retry logic exists. No auth secrets stored in IndexedDB (confirmed).
- **Database impact:** None.
- **Backend/API impact:** None.
- **Recommended order:** Already done.

---

### REQ-26: Notifications

**System-fix §36**

- **Status: COMPLETE**
- **Current:** Full notification service exists. `Notification` model. In-app notifications created by workflow services. `GET/PATCH /notifications`. `NotificationsPage.jsx`. Unread count in header. Notifications do not grant resource access (authorization is server-side).
- **Recommended order:** Already done.

---

### REQ-27: Existing evaluations, defense, final results

**System-fix §37, §38, §39**

- **Status: COMPLETE**
- **Current:** `EvaluationTemplate`, `EvaluationCriterion`, `Evaluations`, `EvaluationScore`, `EvaluationToken` (magic-link). `DefenseSession`, `DefensePanelMember`, `DefenseScore`. `FinalResult`, `GradeConfiguration`. All routes, services, controllers, validators exist. Tests in `stage13-smoke.mjs`, `stage14-smoke.mjs`, `stage15-smoke.mjs`.
- **Gap:** Seed data uses generic criteria not matching the confirmed Appendix III rubric (see REQ-17). Grade weights default to 40/20/40 which are now confirmed from Appendix III (General 25 + Personal 25 + Professional 50 = company evaluation 100%, total weighting vs academic vs defense still configurable).
- **Recommended order:** Update seed data only.

---

### REQ-28: Audit logging

**System-fix §43**

- **Status: PARTIAL**
- **Current:** `AuditLog` model exists (`userId`, `action`, `entityType`, `entityId`, `oldValue`, `newValue`, `ipAddress`, `userAgent`, `createdAt`). `auditService.js` has `writeAuditLog()`. Major actions are audited: login, logout, placement changes, evaluation submission, support letter generation, supervisor assignment. `GET /audit-logs` and `/audit-logs/export` exist.
- **Missing audit actions:** bulk import/export, password change (once implemented), photo upload, branding config changes, clearance approvals, document versioning, department creation, HOD assignment changes.
- **Database impact:** None — model is sufficient.
- **Backend/API impact:** Each new service module must call `writeAuditLog()` for security-sensitive actions.
- **Recommended order:** Integrated throughout all phases (A–I).

---

### REQ-29: Department management by coordinator — CORRECTION from prior implementation

**System-fix §6** — "Coordinator MUST be able to CREATE departments."

- **Status: CONFLICT with prior implementation**
- **Current behavior:** The previous documentation said Coordinator only assigns HODs to existing departments. `catalogService.js` is read-only. Departments were created only via seed.js.
- **Correction:** This is not a conflict with a security rule — it's a corrected requirement. The Coordinator should be able to create and manage departments. This does NOT break any existing security rule. HOD must still NOT be able to create departments.
- **Resolution:** Implement department CRUD for COORDINATOR only (see REQ-01).

---

### REQ-30: Import / export security

**System-fix §50**

- **Status: MISSING** (no import/export infrastructure yet)
- **Requirements when implemented:** Role/dept authorization, file type allowlist (CSV/XLSX only), formula injection protection in generated spreadsheets (prefix dangerous values with `'`), duplicate handling with clear error reporting, transactional atomic imports, audit logging, no passwords in exports, no secrets in exports.

---

### REQ-31: Existing security — must not be weakened

**System-fix §61**

- **Status: COMPLETE**
- **Current:** Argon2id, JWT HS256, hashed refresh sessions with family rotation + reuse detection, RBAC middleware (`requireRole`, `requirePermission`, `requireResourceAccess`), HOD department isolation (`assertHodDepartmentScope`), Zod validation (.strict()), Helmet, CORS, rate limiting (login, refresh), audit logging, secure file handling in `storageProvider.js`, opaque QR/magic-link tokens, transaction safety.
- **Impact of new requirements:** Must not weaken any of the above during implementation.

---

## Summary Status Table

| # | Requirement | Status | Priority |
|---|-------------|--------|----------|
| 01 | Coordinator creates/manages departments | MISSING | HIGH |
| 02 | HOD strict dept isolation (full audit) | PARTIAL | HIGH |
| 03 | HOD + Academic Supervisor multi-role | PARTIAL | HIGH |
| 04 | Frontend role switcher | MISSING | MEDIUM |
| 05 | Student bulk import (CSV/XLSX) | MISSING | HIGH |
| 06 | Academic supervisor bulk import | MISSING | HIGH |
| 07 | Excel/CSV export | MISSING | MEDIUM |
| 08 | Password change | MISSING | HIGH |
| 09 | Forgot password / account recovery | MISSING | HIGH |
| 10 | Profile photo | MISSING | MEDIUM |
| 11 | Flexible internship duration | COMPLETE | — |
| 12 | Internship configuration | MISSING | MEDIUM |
| 13 | Daily logbook | COMPLETE | — |
| 14 | Weekly reports | COMPLETE | — |
| 15 | Monthly / milestone reports | MISSING | HIGH |
| 16 | Report schedule generation | MISSING | LOW |
| 17 | Evaluation seed matches Appendix III | PARTIAL | MEDIUM |
| 18 | University branding / reference numbers | MISSING | MEDIUM |
| 19 | Support letter full workflow | PARTIAL | MEDIUM |
| 20 | Company acceptance enhancements | PARTIAL | MEDIUM |
| 21 | Stipend / allowance information | MISSING | LOW |
| 22 | Clearance workflow | MISSING | MEDIUM |
| 23 | Document versioning / integrity | MISSING | MEDIUM |
| 24 | QR verification | COMPLETE | — |
| 25 | Offline PWA | COMPLETE | — |
| 26 | Notifications | COMPLETE | — |
| 27 | Evaluations / defense / final results | COMPLETE | — |
| 28 | Audit logging (base + gaps) | PARTIAL | MEDIUM |
| 29 | Department management correction | CONFLICT→RESOLVED | HIGH |
| 30 | Import/export security | MISSING | HIGH |
| 31 | Existing security preserved | COMPLETE | — |

---

## Required New Database Models

| Model | Purpose | Migration |
|-------|---------|-----------|
| `PasswordRecoveryToken` | Secure account recovery tokens | New migration |
| `ImportJob` | Track bulk import runs (type, status, rows, errors) | New migration |
| `ProgressReport` | Monthly/milestone internship reports | New migration |
| `InternshipConfiguration` | Configurable program rules per dept/year | New migration |
| `UniversityBrandingConfig` | Logo, stamp, signature, reference prefix | New migration |
| `OfficialDocumentSignature` | Signing/stamping audit trail | New migration |
| `ClearanceRecord` | Company + university clearance tracking | New migration |

## Required Schema Extensions (no new model, just fields)

| Model | New Fields |
|-------|-----------|
| `User` | `profilePhotoPath String?` |
| `InternshipOpportunity` | `hasStipend`, `stipendAmount`, `stipendFrequency`, `stipendNotes` |
| `Document` | `version Int`, `versionOfId String?` (self-relation) |
| `SupportLetter` | `approvedByUserId`, `approvedAt`, `signedByUserId`, `signedAt`, `stampedAt`, `issuedAt`, `referenceNumber String?` |

---

## Recommended Implementation Order

| Phase | Area | Key work |
|-------|------|---------|
| A | Department management | POST/PATCH /departments (COORDINATOR only). Update seed. Update Appendix III eval criteria in seed. |
| B | Multi-role + role switcher | HOD create flow supports AS profile. `activeRole` in uiStore. Role switcher in Header. |
| C | Bulk import framework | `ImportJob` model. Reusable import service. Student + AS import endpoints + wizard UI. |
| D | Profile / password / recovery | Password change endpoint. Forgot/reset endpoints + `PasswordRecoveryToken` model. Profile photo upload. |
| E | Internship configuration | `InternshipConfiguration` model. CRUD endpoints. |
| F | Monthly / milestone reports | `ProgressReport` model. Full route suite. Report schedule utility. |
| G | Official document system | `UniversityBrandingConfig`, `OfficialDocumentSignature` models. Branding CRUD. Extend support letter workflow. Document versioning. |
| H | Acceptance + stipend | Stipend fields on Opportunity. Company official fields on acceptance. |
| I | Clearance | `ClearanceRecord` model. Clearance workflow routes. |
| J | Export | CSV/XLSX export endpoints for students, placements, attendance, grades. |
| K | UI integration | Wire all new backend modules to frontend pages. Sidebar updates. |
| L | Security hardening | HOD isolation audit across all modules. Import/export security. Audit logging for new actions. |
| M | Tests | New smoke tests per phase. Regression of all previous tests. |
| N | Documentation | `docs/implementation/system-fix.md`. Update architecture docs. |

---

## Unresolved University Policy Questions

These cannot be implemented without university confirmation:

1. **Final grade approval authority** — who can officially approve/publish a FinalResult? The docs mark this NEEDS UNIVERSITY CONFIRMATION. No implementation until confirmed.
2. **Digital signature legal validity** — does the university accept a digital signature image as legally equivalent to a physical signature? This affects how far to implement the signature workflow.
3. **Digital stamp legal validity** — same question for official stamp/seal.
4. **Forgot password delivery** — is email/SMS infrastructure available, or should a manual admin-reset flow be used?
5. **HOD can approve final results** — the current implementation allows HOD to approve final results. If final-result approval authority differs from supervisor-assignment approval, this needs clarification.
6. **Monthly report sign-off** — does the Appendix V monthly report require the academic mentor's physical signature only, or can a digital approval in the system replace it?
7. **Clearance authorities** — which offices are required for university clearance? The system needs to know the types.
8. **Supervisor workload maximum** — still configurable, no hard-coded number.
9. **Report schedule for <45-day internships** — is a monthly report still required for a 45-day placement, or only for 3+ month placements?

---

## Conclusion

**COMPLETE and working:** Daily logbook (with offline), weekly reports, placements, placement requests, acceptance workflow, support letter QR, supervisor assignments, evaluations, defense, final results, notifications, audit log base, HOD department isolation (for supervisor assignments).

**Code-complete ON DISK (verified by file/mount/migration inventory, all untracked):** Department management by Coordinator, student bulk import, password change, monthly/milestone progress reports + internship configuration, university branding/reference numbers, clearance workflow, official document versioning, exports, account recovery — **backend surface AND client feature folders/routes/nav all present.**

**CRITICAL MISSING items:** none backend (Phase 6–8 code-complete); see Phase 5/6–8 entries for the single environmental (port-5000 stale-listener) blocker to full-GREEN certification.

**IMPORTANT MISSING items:** client-side surfaces for the newest Phase 6–8 officialisation screens beyond the existing nav-mounted pages, plus the UI's final-result export button wiring — flagged in audit entries, not in this summary.

**DATA UPDATES NEEDED without code change:** Evaluation seed criteria must be updated to match confirmed Appendix III rubric.

Ready for Phase 6–8 certification to begin (single clean listener).

## Phase 5 � Reporting suite (backend) � status: IN PROGRESS (suite RED)
- Backend fully in place and wired: `ProgressReport` model + `ProgressReportType/Status` enums, `InternshipConfiguration` model (reporting cadence) in prisma schema; services/controllers reconciled (MISSING: [] both sides); all Phase 5 routes mounted in `/api/v1` (`/internship-configurations`, `/placements/:id/progress-reports`); AUDIT actions + role permissions present (student submit/manage, HOD internship-config view/manage + progress-report manage, coordinator).
- Phase 5 regression suite written: `server/tests/stage21-progress-reports.mjs` (replaces empty placeholder; node --check SYNTAX-OK).
- UNRESOLVED / NON-CODE ROOT CAUSE: stage21 is RED, but proved environmental � TWO server processes are simultaneously listening on port 5000 (stale boot left behind). Probe results flip between runs (401/404/500-P2021) even for the SAME Phase4-green routes (departments/academic-years/placements served 200 by one listener, 404 by the other). Phase 5 routes are mounted and prisma tables exist (`internship_configurations`, `progress_reports` verified in information_schema).
- NEXT (one command): kill ALL pids listening on 5000 (incl. stale `tmp-server-pid.txt`/`tmp-cleanboot-pid.txt` values) then boot exactly ONE `node src/server.js` with a fresh pid file, re-run `node tests/stage21-progress-reports.mjs` to completion; then re-run the green baseline (stage16 + stage19 + stage20) against that single listener. Then close Phase 5 entry.
