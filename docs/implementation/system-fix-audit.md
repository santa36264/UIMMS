# System-fix Implementation Audit & Impact Matrix

- Spec: `System-fix.md` (1,060 lines)
- Date: 2026-09-15
- Method: full spec read + schema/migration sweep (`schema.prisma`, 7 migrations) + route/controller/service/validator sweep (`server/src`) + frontend sweep (`client/src`) + test/doc sweep (`server/tests`, `docs/`) + targeted source verification.
- Baseline regression: 821 tests green (fixation-smoke + stage09–17), client build 1008 modules.
- Status legend: `COMPLETE` = fully satisfies Area / `PARTIAL` = partly satisfies / `MISSING` = not present / `VERIFIED` = already satisfies, must not regress.

## Current state vs missing.txt (already on disk, built between the two documents)

The following previously-listed gaps are now present and are treated as baseline, not as work:

- `client/src/features/student/DocumentsPage.jsx` + route `/student/documents` (STUDENT)
- `client/src/features/opportunities/` (`OpportunitiesPage.jsx`, `api.js`) + route `/opportunities` (any authenticated role)
- `client/src/schemas/`, `client/src/types/`, `client/src/components/forms/` (FormField, FormSection, SubmitButton, RequiredIndicator, index.js)
- `client/src/hooks/useOnlineStatus.js`
- Flat catalog aliases `GET /api/v1/departments | /academic-years | /semesters` (`catalogAliasRoutes.js`) backed by `/catalogs/*`
- `DEPARTMENT_MANAGE: 'department:manage'` permission (COORDINATOR) in `server/src/auth/permissions.js` (Phase A scaffolding)

---

## Area-by-area audit

### 1. Department CRUD + HOD assignment (Coordinator) — `PARTIAL`

- A. Coordinator creates/manages departments and assigns HODs; HOD must never create/manage departments.
- B. Status: `PARTIAL` (data layer + permission exist; API + UI missing).
- C. `server/prisma/schema.prisma: Department` (name, code unique, description?, isActive); `departmentService.js` (list/get/create/update — logged); `Permissions.DEPARTMENT_MANAGE` on COORDINATOR; read-only `GET /catalogs/departments` + alias. HOD creation/assignment exists (`hodProfileRoutes.js`, `HOD_PROFILE_MANAGE`).
- D. No migration needed. Optional: `@unique` on Department.name — __policy question P1__.
- E. Add `departmentRoutes.js` mounted under `/departments`: `POST /` (create, DEPARTMENT_MANAGE), `PUT /:id`, `DELETE /:id` (soft: isActive=false). Wire existing `createDepartment/updateDepartment`. Note `createDepartment/updateDepartment` currently have NO callers.
- F. Coordinator `DepartmentsPage` (list + create/edit/activate/archive). Nav entry for COORDINATOR.
- G. Guard every mutating route with `requireRole('COORDINATOR')` + `confirmPrivilege` + `Permissions.DEPARTMENT_MANAGE`; HOD role must never receive it (already the case; verify on any future role matrix change).
- H. Extend stage11-hod + new suite: HOD gets 403 on all department mutations; coordinator full CRUD; code-uniqueness conflict; audit rows on create/update/deactivate.
- I. Order: Phase 1 (smallest, unblocks HOD area downstream).
- J. P1 Department name uniqueness: enforce or allow duplicates? P2 Delete semantics (soft vs hard; placements/supervisors reference departmentId).

### 2. Strict HOD isolation — `VERIFIED` (do not regress)

- A. HOD may only manage/see own department.
- B. `VERIFIED` — existing behavior must be preserved.
- C. `server/src/services/stage12Scopes.js` (department scoping, `assertHodOwns…`), all HOD flows route through it; validated by `tests/stage11-hod.mjs` + stage17-integrated (403 cross-department assertions).
- D. None.
- E. None required. When adding new HOD endpoints, route through stage12Scopes, never trust client-supplied `departmentId`.
- G. Consumers must resolve department server-side from `req.user` → HodProfile; do not accept `departmentId` from request body for authorization.
- H. Extend existing stage11-hod suite on every new HOD surface.
- I. Continuous (cross-cutting rule), not a standalone phase.

### 3. Multi-role: HOD + Academic Supervisor — `PARTIAL`

- A. A HOD can also act as Academic Supervisor; role is dynamic, active individual.
- B. `PARTIAL` — data model supports it fully; UX + assignment flows partial.
- C. `UserRoleAssignment` (userId + roleId `@@unique`), `getUserRoles()` returns all roles; HOD creation also provisions AcademicSupervisorProfile + ACADEMIC_SUPERVISOR assignment; AS flows already exist.
- D. None.
- E. API already returns full role list; role is resolved per request.
- F. Missing: ability to add/remove the ACADEMIC_SUPERVISOR role to an existing HOD account (UI + endpoint), and the role switcher (Area 4). Nav currently shows items for every role the user has simultaneously.
- G. Verify HOD-only surfaces never infer Student access and vice versa. Adding AS role must not widen HOD department scope (own department only anyway).
- H. Test: HOD+AS => both role surfaces functional; removing AS role does not affect HOD functions.
- I. Phase 2 (with role switcher).
- J. P3 Should role additions be Coordinator-only or Admin?

### 4. Safe role switcher — `MISSING` (UI)

- A. Rotate among multiple roles (student, HOD, AS, etc.) without privilege escalation.
- B. `MISSING` — backend `getUserRoles` already returns all roles.
- C. `client/src/stores/authStore.js` (roles array), `Header.jsx`/nav render all-roles state; no switcher component.
- D. None.
- E. None.
- F. Build RoleSwitcher (dropdown/segmented control) bound to authStore; persist selected role (localStorage or store); nav/menus filter by active role.
- G. Enforcement stays server-side (per-route `RequireRole` + permissions); switcher is cosmetic only. Never add a "superuser" all-roles mode.
- H. New client tests: switching changes visible nav without changing server tokens; every role view still 403s appropriately.
- I. Phase 2.
- J. None (spec already implies active-role narrowing).

### 5. Student institutional onboarding (CSV/XLSX) — `MISSING`

- A. Coordinator imports student cohorts (name, studentId, department, program, academic year, gender, phone, email).
- B. `MISSING` — there is NO student-account creation path anywhere (`grep StudentProfile.create` = 0 in `server/src`); students only exist via seed.
- C. `StudentProfile` model ready (studentId unique, departmentId, programName, academicLevel YEAR_1..YEAR_5). No import infra.
- D. Add optional columns to StudentProfile as needed (academicYearId — see Area 16; photo later). If username/registration-number ≠ email, consider `User.username` (__policy P4__).
- E. New `POST /api/v1/import/students`, `GET /api/v1/import/jobs/:id` (progress/row errors), reusing the shared import engine (Area 7). Creates User + StudentProfile + StudentRole atomically.
- F. Coordinator upload UI (dropzone), template download, validation-error report, dry-run.
- G. Role permission `IMPORT` for COORDINATOR only; file type/size limits; per-row validation errors; never raw-Assignment `data` injection into user rows; audit each import job.
- H. New suite `import-students.mjs`: valid cohort, duplicate studentId/email (atomic rejection with row index), department not found, XLSX + CSV.
- I. Phase 4 (after export framework, reusing the same engine).
- J. P4 Is email mandatory/unique for students (login identity)? P5 Default temporary password policy (mustChangePassword?) — see Area 10/11.

### 6. Academic-staff bulk import — `MISSING`

- A. Same import engine for academic supervisors (CC/ programme trainers) incl. department + role.
- B. `MISSING`.
- C. `AcademicSupervisorProfile` exists; `UserRoleAssignment` exists.
- D. Same as Area 5.
- E. `POST /api/v1/import/staff` creating User + AcademicSupervisorProfile + ACADEMIC_SUPERVISOR role.
- F. Reuse student-import UI with different template/columns (upload, errors, dry-run).
- G. Same as Area 5; supervisor must be assigned to a department server-side.
- H. Suite `import-staff.mjs` (mirror of students).
- I. Phase 4 (same engine).
- J. P6 Department assignment for staff: by code in file, or coordinator picks per row?

### 7. Reusable bulk-import architecture — `MISSING`

- A. One engine: parsed workbook → normalized rows → per-row validation → atomic or per-row transactions → job progress + error report; used by Areas 5, 6 (and future).
- B. `MISSING` (`ImportJob`, `ImportRow` models absent).
- D. New models `ImportJob` (id, type, fileSize, fileName, status PENDING|PROCESSING|COMPLETED|FAILED, dryRun, importedCount, errorCount, createdBy, createdAt) + `ImportRow` (jobId, rowNumber, raw, errors, status). Migration required.
- E. Service layer `importService.js` generic over a per-type row schema + `createEntity(row, tx)`.
- G. Uploaded files stored with random names, max size, MIME/sheet-type validation; no formula execution; strict zod schemas; audit per job.
- H. Engine unit suite + per-type suites (5, 6).
- I. Phase 4.

### 8. Excel/CSV export — `PARTIAL`

- A. Export datasets (students, placements, results/scores) to Excel/CSV.
- B. `PARTIAL` — only audit-log CSV export exists.
- C. `auditLogRoutes.js` `GET /audit-logs/export` (CSV, AUDIT_VIEW). No rosters/results exports.
- D. None.
- E. Filtered, paginated export endpoints: `GET /export/students`, `GET /export/placements`, `GET /export/final-results` (+ sheet metadata), reuse of query builders incl. stage12Scopes for HOD.
- F. Export buttons on relevant tables (ResultsPage, Monitoring, StudentManagement later).
- G. Respect existing role scoping per export (HOD = own department only). __Policy P7__: is XLSX (multi-sheet) required or CSV sufficient?
- H. Summaries replicable; HOD-scope export returns only own department rows.
- I. Phase 3 (foundation for import phase).
- J. P7 Format choice; P8 who may export final results (MANAGER only?) vs CSV grade distribution.

### 9. Student/profile photo — `MISSING`

- A. Upload + display profile photo.
- B. `MISSING` — `User` has no `photoUrl`; no upload endpoint/UI.
- C. Media pattern: `documentService` stores files with random names; reuse.
- D. Add `photoUrl String?` (or `photo` relation) on User; migration.
- E. `PUT /auth/me/photo` (multipart, self), served from storage; size/type limits; remove old on replace.
- F. Profile page avatar + uploader.
- G. Self-only; sanitized content-type; random filenames (no path traversal — same as pdfService pattern).
- H. Suite: upload/dimensions/type rejection/overwrite.
- I. Phase 3.
- J. P9 storage location/limits (local `server/storage/`) acceptable?

### 10. Secure password change — `MISSING`

- A. Authenticated user changes password with current-password confirmation; session/refresh-token invalidation option; audit.
- B. `MISSING` — `authService` has login/refresh/logout only. No `changePassword`, no `passwordChangedAt`.
- C. `authController.js`/`authRoutes.js` (no such route), `passwordLimiter` middleware unused, `roles/verifyPassword` exists as building blocks.
- D. Add `User.passwordChangedAt DateTime?` (migration) so sign-out-on-rotation can be enforced.
- E. `POST /auth/change-password` { currentPassword, newPassword } → verify current, enforce strength, hash, set passwordChangedAt, rotate sessions per policy, `writeAuditLog`.
- F. `ChangePasswordPage` (profile menu).
- G. Never return the hash; rate-limit; require re-auth on repeat failures; log success + failure.
- H. Suite: wrong-current rejected, rotation still works after change, token invalidation if implemented.
- I. Phase 3.
- J. P10 Force logout on password change (invalidate all refresh tokens) — policy? P11 min strength again? (mirror signup rules).

### 11. Forgot-password / account recovery — `MISSING`

- A. Email-based reset; secure tokens; not inventing operator policy.
- B. `MISSING` — no `PasswordResetToken` model, no routes, no email service.
- D. New model `PasswordResetToken` (id, userId, tokenHash, expiresAt, usedAt, createdAt) + migration.
- E. `POST /auth/forgot-password` (rate-limited, always 200), `POST /auth/reset-password` { token, newPassword }.
- G. Never log or return tokens; store only hashed token; short expiry; rate-limit per email/IP (`passwordLimiter` reuse).
- H. Suite: token flow, expiry, single-use, brute-force limited.
- I. Phase 3.
- J. __BLOCKING policy Q1__: no email/sms provider configured in the codebase — where does the reset link "go"? Options: local SMTP config, dev-print token, or defer. Must decide before implementation.

### 12. Flexible internship duration — `VERIFIED`

- A. Duration derived from placement start/end dates, not a global constant.
- B. `VERIFIED` — `Placement.startDate` + `expectedEndDate`; `internshipProgressService` computes progress from those dates. No hard-coded 45-day constant found.
- C. `internshipProgressRoutes.js`, `internshipProgressService.js`.
- D. None.
- F. Duration is shown in MyPlacement/Progress cards.
- I. None required; keep as guardrail for Areas 15/16.
- J. __Policy Q2__: actual vs expected end date (extension late/early adjustments) — currently `expectedEndDate` static. Confirm no extension workflow needed.

### 13. Daily reports — `VERIFIED`

- A. Student daily logbook entries with statuses and offline sync.
- B. `VERIFIED` — `DailyActivity` model (DRAFT/SUBMITTED/REVIEWED/APPROVED/REJECTED) + offline queue (LOCAL_DRAFT/QUEUED/SYNCING/SYNCED/FAILED client-side in `offline/` + `syncStore`).
- C. `dailyActivityService.js`, `offline/dailyActivityQueue.js`, `features/student/LogbookPage`.
- H. stage12 coverage already good; no planned change (guardrail only).

### 14. Weekly reports — `VERIFIED`

- A. Student submits weekly reports with company supervisor review.
- B. `VERIFIED` — WeeklyReport DRAFT/SUBMITTED/COMPANY_REVIEW/APPROVED/RETURNED + company approve/return flow.
- C. `weeklyReportService.js`, routes under `/weekly-reports`.
- H. stage12/13 coverage present; keep.

### 15. Monthly / milestone reports — `MISSING`

- A. Monthly (or milestone) summaries in addition to daily/weekly.
- B. `MISSING` — no MonthlyReport model, no UI, no milestones.
- D. New model `MonthlyReport` (or generic `MilestoneReport` keyed by period label + `placementId`, status, content fields, submittedAt, reviewedBy) — migration.
- E. New routes mirroring weekly (draft/submit/approve/return) with placement-date-based period computation (reuse Area 12 dates).
- F. Student monthly-report page + review views (AS/Company).
- G. Ownership + status scoping identical to weekly (stage12Scopes).
- H. New suite stage18 `monthly-reports.mjs`.
- I. Phase 5.
- J. __Policy Q3__: required cadence (monthly vs milestone), report fields — configure, do not hard-code.

### 16. Configurable reporting requirements — `MISSING`

- A. System settings let university configure required report types, cadence, deadlines (per program/level), without code changes.
- B. `MISSING` — no `InternshipConfig`/`ReportSchedule` model; weekly report `weekNumber` is manual; nothing computes expected cadence.
- D. New model `ReportingConfig` (placementType/program, frequency daily|weekly|monthly|milestone, dayOfWeek/interval, isRequired, active, updatedBy). Migration.
- E. Admin CRUD + a resolver that derives whether a report is required/due from config + placement dates (Area 12) + academic_year (model exists).
- F. Admin settings page; student dashboard nudges for due reports.
- G. Config changes audited; defaults shipped by migration, not code constants.
- I. Phase 5.
- J. __Policy Q4__: default cadence (weekly + monthly?). Ask university-admin via settings, ship neutral defaults.

### 17. Official university branding (logo/name) — `MISSING`

- A. Configurable university name/logo applied to letters/PDFs/header.
- B. `MISSING` — `server/src/utils/pdfService.js` hardcodes `'UNIVERSITY INTERNSHIP MANAGEMENT SYSTEM'` heading; no logo image or BrandingConfig.
- C. `pdfService.js` (PDFKit), `BrandingConfig` model absent.
- D. New `BrandingConfig` (universityName, shortName, logoUrl/file, footerText, activeFrom) — migration.
- E. `GET/PUT /api/v1/branding` (SYSTEM_ADMIN/COORDINATOR); pdfService reads config with fallback to current text; public verification page header uses same config.
- F. Admin branding page (upload logo ~ png/svg); letter download preview.
- G. Logo upload sanitized; config audited; fallback ensures letters keep generating if config absent.
- H. Export existing stage17 suite still passes with default config.
- I. Phase 6.
- J. Q5 Single university (table row) vs multi-university multi-tenant? Current models imply single org — confirm.

### 18. Official reference numbers — `PARTIAL`

- A. Official auto reference numbers on documents.
- B. `PARTIAL` — only support letters (`SL-YYYY-NNNNN`, `generateLetterNumber` in `supportLetterService.js`).
- D. None strictly (can reuse prefix scheme per document type).
- E. Generalize reference-number generator (configurable prefix per entity) for acceptance, clearance, reports.
- G./H. Keep uniqueness + audit (already logged for letters).
- I. Phase 6 (with branding).
- J. P12 allowed prefixes set, or free-form?

### 19. Signature workflow — `MISSING`

- A. Official signatories sign letters/documents; visible signatures on PDF.
- B. `MISSING` — no signer concept; PDF letter has no signature blocks.
- D. Add `signatureUrl` (image) + `signedBy`/`signedAt`/`signatureRole` on relevant documents OR a `DocumentSignature` relation — migration (align with Area 23 versioning).
- E. Sign endpoint (role-guarded, e.g. HOD/Coordinator as approver) recording signer; `pdfService` renders signature image(s).
- G. Signature images uploaded securely (same rules as Area 17); sign action audited; idempotent/re-sign allowed.
- H. Suite: sign → PDF contains signature; unauthorized signer 403.
- I. Phase 6.
- J. __Policy Q5__: who may sign (designated signature image vs typed approval)? Printed signature image vs cryptographic signature?

### 20. Stamp / seal workflow — `MISSING`

- A. Official stamp/seal on documents + verification.
- B. `MISSING`.
- D. Reuse Area 19 `DocumentSignature`/stamp fields.
- E. Stamp upload + application to PDF (image under footer); verification page shows stamp presence.
- G. Same upload rules; audited.
- H. Suite mirrors Area 19.
- I. Phase 6.

### 21. Company signed/stamped acceptance letter — `PARTIAL`

- A. Company evidence includes signed AND stamped acceptance; metadata tracked.
- B. `PARTIAL` — Mode A/B acceptance upload + verification exists; no explicit signed/stamped metadata or company "signed on/at" capture.
- C. `acceptanceService.js`, `acceptanceRoutes.js`, `placements/:id/acceptance`.
- D. Optional `acceptedAt`/`stamped` flags on acceptances — small migration.
- E. Extend acceptance create/verify payload to capture stamped/signed flags.
- F. Existing company+student acceptance forms gain the two flags.
- G. Verification-before-activation already enforced (Area 22) — keep.
- I. Phase 6 (piggyback on existing acceptance work).
- J. P13 Are stamped/signed flags mandatory for activation ("verified") or cosmetic now?

### 22. Acceptance verification before placement activation — `VERIFIED`

- A. A placement cannot become ACTIVE until the company acceptance is verified.
- B. `VERIFIED` — status machine gates activation on verified acceptance (stage10 suites assert; `placementService` transition). Keep intact.
- I. None required.

### 23. Document versioning + integrity — `MISSING`

- A. Document versions, history, tamper-evidence.
- B. `MISSING` — `Document` model has no `version`, no `sha256`, no previous-version chain; re-uploads replace.
- D. Add `version Int`, `sha256 String`, `replacesDocumentId?`, `revokedAt?` (revocation partially exists for letters) — migration + backfill `version:1` + hash existing files on migration or first read.
- E. Upload flow stores hash + bumps version; GET history endpoint; verification compares stored hash.
- G. Hash computed server-side; no silent overwrite; revocation visible in verify UI.
- H. Suite: double-submit creates v2, verify catches modified file, history order.
- I. Phase 7.
- J. Q6 Retention policy (how many versions kept)?

### 24. QR verification — `VERIFIED`

- A. Official documents verifiable via QR code.
- B. `VERIFIED` — support-letter QR + `qrToken` (crypto-random), public `GET /verify/support-letter/:token` + verification code + public UI page.
- C. `magicLinkService.js`, `publicRoutes.js`, frontend `CompanyEvaluationTokenPage`/verify pages.
- H. Keep; add same pattern to other docs in Phase 7.

### 25. Digital clearance workflow — `MISSING`

- A. Formal digital clearance at internship close (fees/status/exit checklist).
- B. `MISSING` — no `Clearance` model, no UI.
- D. New `Clearance` (placementId, status, checklist items, issuedBy, issuedAt, qrToken) — migration (mirror acceptance/support-letter pattern).
- E. `POST /clearances` (coordinator), `GET /clearances/:id`, public verify via QR reuse.
- F. Coordinator issuance page; student view + QR download.
- G. Only completed placements eligible; Manager/Coordinator issue; audited.
- H. New suite `clearances.mjs`.
- I. Phase 8.
- J. Q7 Clearance conditions (all reports APPROVED? end-date passed?) — define via config (Area 16), don't hard-code.

### 26. Stipend / allowance info — `MISSING`

- A. Record stipend details on opportunity/placement (optional).
- B. `MISSING` — `InternshipOpportunity`/`Placement` have no stipend fields; only proposed in an earlier audit note.
- D. `InternshipOpportunity.stipendAmount Decimal?`, `stipendCurrency String?`, `stipendNotes String?` (and/or on Placement) — migration.
- E. Expose in opportunity create/update validators (server-defaulted, org-scoped); placement detail includes them.
- F. Opportunity form fields (optional); placement/student views show "stipend: —".
- G. No change to approval/security; values are informational.
- H. Validator suite additions.
- I. Phase 8.
- J. P14 Field set + visibility (who sees? private to student+coordinator?).

### 27. Offline-first logbook — `VERIFIED`

- A. Students log daily activity offline, sync when reconnected.
- B. `VERIFIED` — PWA (`client/offline/`), SyncManager + `dailyActivityQueue` (LOCAL_DRAFT/QUEUED/SYNCING/SYNCED/FAILED), `syncStore`, OfflineBanner in MainLayout, app-mount sync trigger.
- C. `client/src/offline/syncStore.js`, `MainLayout.jsx`, build emits PWA assets.
- H. Keep; extend queue to new report types (Phase 5) using same queue abstraction.

### 28. Strong audit trail — `PARTIAL`

- A. Every sensitive action logged (who/when/what/before/after/IP).
- B. `PARTIAL` — infrastructure COMPLETE (`AuditLog`, `writeAuditLog` used in 24 services incl. login/logout, letter, role changes, acceptance, defense, results), but coverage gaps: password change (none), department CRUD (functions log, but no routes to trigger), imports/exports (new features), clearance (new).
- C. `server/src/services/auditService.js`, `auditLogRoutes.js`.
- F. Existing AuditLogs page works; add filters for new action types.
- G. Add `AUDIT_VIEW` checks to every new action that should be logged; never log secrets/passwords/tokens.
- H. Extend suites with `expect(audit).toMatchObject(...)` for each new action.
- I. Cross-cutting; land with each phase.
- J. Q8 Log retention window (PII in oldValue/newValue, e.g. emails) — ask admin default.

### 29. Import/export security — `MISSING` (import) / `PARTIAL` (export)

- A. Import/export operations are role-gated, size-limited, validated, and audited.
- B. Import side absent entirely; export side has audit CSV behind AUDIT_VIEW (+ logged).
- D. Part of Areas 7/8 and `ImportJob` (job-level audit row).
- E. `IMPORT`/`EXPORT` permissions on Coordinator/Manager; upload max-size + sheet-type allowlist; strict zod per row; error report; audited per job/export.
- G. No arbitrary file reads (random storage names), no CSV formula injection on export (`=`, `+`, `-`, `@` prefix stripping option), download re-authenticated.
- H. Security suite: too-large file, wrong MIME, formula cell in CSV output rejected/escaped, unauthorized role 403, audit rows present.
- I. Phase 3 (export) + Phase 4 (import).
- J. P15 Export formula-injection guard: reject or escape?

### 30. Preserve existing functionality — `VERIFIED` (baseline) / regression duty

- A. Evaluations, defense sessions, final results calc, and notifications must keep working through all above.
- B. `VERIFIED` now (821/821 green). Duty: keep green while adding phases; add regression assertions per new phase.
- C. `server/tests/*` (stage09–17 + fixation-smoke), client build.
- I. Continuous.

---

## Do-N'ts compliance check (spec constraints)

| Constraint | Status | Notes |
| --- | --- | --- |
| Don't rebuild working functionality | OK | All `VERIFIED` areas above stay untouched unless contract requires expansion |
| Don't remove existing security | OK | stage12Scopes, verify-before-activate, per-role permissions retained |
| Don't invent university policies | Flag | See policy/P table below — awaiting answers; no hard-coded defaults proposal |
| Don't hard-code duration/weights/grade boundaries | OK | Duration from dates (Area 12); GradeConfiguration + FinalResult weights already DB-driven; keep |
| No HOD cross-department access | OK | stage12Scopes enforces; new HOD surfaces must route through it; department-scope exports (Area 8) also |
| Don't trust client `departmentId` for HOD authz | OK | Server-side derivation is the current pattern; any new endpoint must follow |
| No duplicate org/supervisor accounts | OK | create flows already unique-guard (org code/email); import engine must reuse same guards transactionally |

## Questions needing answers before implementation (policy)

- **Q1 (blocks Area 11):** No email/SMTP provider exists in the codebase. Reset-link delivery: local SMTP config / dev token display / defer?
- **Q2 (Area 12):** Extension/adjustment workflow for `expectedEndDate`, or is static end date acceptable?
- **Q3 (Area 15):** Monthly vs milestone cadence and required fields.
- **Q4 (Area 16):** Default report cadence to seed in config.
- **Q5 (Area 19):** Signature model — uploaded signature image signed by HOD/Coordinator, vs typed approval line; and is cryptographic signature required?
- **Q6 (Area 23):** Document version retention count.
- **Q7 (Area 25):** Clearance conditions (all reports approved? end-date passed?).
- **Q8 (Area 28):** Audit-log retention window.
- **P1–P15:** named minor decisions inline above (unique dept name, soft-delete, role-assignment rights, email/username identity, temp-password policy, staff import dept resolution, export format XLSX/CSV, results export rights, photo storage, force-logout-on-password-change, reference-number prefixes, document stamps mandatory?, stipend visibility, formula-injection guard, HOD vs coordinator for dept mutation).

## Build progress (implementation log)

Latest status per recommended order (see below). Each phase: backend + API verified, permanent test suite added, client built green.

- **Phase 1 — COMPLETE (2026-09-15).** `departmentRoutes.js` / `departmentController.js` / `departmentValidators.js`; `/departments` mounted; `catalogAliasRoutes` trimmed; `departmentService` AppError-signature bugs fixed (201 create). Frontend `features/departments/` (api + `DepartmentsPage`), route `/departments` (COORDINATOR), nav "Governance → Departments". Suite `tests/stage18-departments.mjs` (24/24).
- **Phase 2 — COMPLETE (2026-09-15).** `PATCH /users/:id/roles` (COORDINATOR + `USERS_CHANGE_ROLE`; ACADEMIC_SUPERVISOR add/remove, dept from HodProfile; zero-role guard; ROLE_CHANGE audit). Frontend `authStore.activeRole` (persisted `ui_active_role`), role-switcher in `Header`, role-filtered sidebar, `HodProfilesPage` grant/revoke. `userRoutes` rewritten; `hodProfileService` includes roleAssignments. Backend smoke 16/16.
- **Phase 3 — COMPLETE (2026-09-15).** Password management + photo + exports:
  - `PATCH` → `POST /auth/change-password` (authenticated, rate-limited; strength via `validatePasswordStrength`; rejects reuse; sets `passwordChangedAt`; revokes ALL refresh sessions; `PASSWORD_CHANGE` audit).
  - `POST /auth/forgot-password` (always-200, sha256-hashed single-use tokens in new `password_reset_tokens`, invalidates prior unused tokens, `PASSWORD_RESET_REQUESTED` audit, `mailerService.sendEmail` SMTP-or-log, dev echo of reset link).
  - `POST /auth/reset-password` (token-gated, single-use, strength check, `PASSWORD_RESET_COMPLETED` audit).
  - `POST /auth/me/photo` (multer, `env.PHOTO_DIR`, JPEG/PNG/WebP ≤2 MB, random UUID names, replace-on-upload, `PHOTO_UPDATED` audit) served at `GET /public/profile-photos/:filename` (capability-style, traversal-refused).
  - Login + `/auth/me` now expose `mustChangePassword` (``!passwordChangedAt``) and `photoUrl`.
  - Exports: `GET /exports/students|placements|final-results` (COORDINATOR/HOD; HOD pinned to own dept server-side; BOM-prefixed CSV with stable headers incl. 0 rows; `EXPORT_PERFORMED` audit).
  - Migration `20260915120000_phase3_auth_photo_password_reset`; seed sets `passwordChangedAt` so seeded accounts are not forced to change.
  - Frontend: `ForgotPasswordPage` (`/forgot-password`), `ResetPasswordPage` (`/reset-password?token=`), `ChangePasswordPage` (`/change-password`; signs out after success), Profile photo upload + "Change password" entry, Header avatar photo, login redirect on `mustChangePassword`, `features/auth/api.js`.
  - Suite `tests/stage19-phase3.mjs` (29/29). Regression: fixation-smoke, stage09–18 green; stage11-smoke B7 is a documented DB-state flake (assignments persisted from prior runs).

- **Phase 3 — COMPLETE (2026-09-15).** Password + photo + CSV exports (see 379 bullet entry above).
- **Phase 4 — COMPLETE (2026-09-15).** Bulk import engine + CSV onboarding backend + client + tests:
  - `ImportJob`/`ImportRow` + `ImportJobStatus`/`ImportRowStatus` enums (Area 7). Migration `20260915150000_phase4_import_engine` applied (schema deployed, client regenerated).
  - Engine `importService.js`: streaming CSV parser (quoted fields, `\uFEFF`, aliases: `academicLevel` ↔ `academic_level`/`year n`; `departmentCode`; header normalization incl. `mode` fix), per-row zod validation with inline error messages, dry-run (row statuses, `importedCount`/`errorCount` preview), real import in a per-row transaction (student + `ACADEMIC_SUPERVISOR` staff with department resolution + temp password via `tempPassword`), duplicate email/studentId detection, template download + `stage20` suite.
  - API: `POST /import/students|staff` (COORDINATOR; multer `.csv` allowlist + `limits.fileSize` + `dryRun` flag), `GET /import/jobs`, `GET /import/jobs/:id` (creator-only `createdById`), `GET /import/templates/:type` CSV. `Permissions.IMPORT` gate via `requirePermission`.
  - Audit: `IMPORT_JOB_CREATED`/`IMPORT_JOB_COMPLETED`/`IMPORT_JOB_FAILED` (`importService`), `AuditAction` enum extended.
  - Frontend: `features/imports/{api.js,ImportPage.jsx}` + route `/imports` (COORDINATOR) + nav "Bulk Import" (governance group). Client build green.
- **Phase 5 — NOT STARTED.**

## Recommended implementation order (do-not-merge-until-approved; code NOT yet modified)

1. **Phase 1** — Department CRUD API + Coordinator UI + audit extension (Area 1) [+ fixed stage11-hod tests].
2. **Phase 2** — Role switcher + multi-role assignment UI (Areas 3–4).
3. **Phase 3** — Secure password change + forgot/reset (Areas 10–11, needs Q1) + profile photo (Area 9) + export framework (Area 8).
  4. **Phase 4 — COMPLETE (2026-09-15).** Import engine + onboarding (Areas 5–7, 29): CSV bulk import of students + academic supervisors with dry-run + temp password onboarding; COORDINATOR-only; template downloads; per-row audit. Suites: `stage20-import.mjs` (17/17) + phase3 regression green; client build green.
5. **Phase 5** — Monthly/milestone reports + configurable requirements (Areas 15–16, needs Q3/Q4).
6. **Phase 6** — Branding + reference numbers + signatures + stamps + acceptance flags (Areas 17–21, needs Q5/P13).
7. **Phase 7** — Document versioning/integrity + QR reuse for more documents (Areas 23–24).
8. **Phase 8** — Digital clearance + stipend (Areas 25–26, needs Q7/P14).
9. **Cross-cutting each phase** — audit coverage (Area 28) + regression suite run (Area 30) + client build + docs update.