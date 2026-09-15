# UIMMS — Paperless University Internship Workflow: Fixation & Requirements Document

## Table of Contents

1. [Constraint](#1-constraint)
2. [Core Design Principle — Paperless University Workflow](#2-core-design-principle--paperless-university-workflow)
3. [Do Not Invent University Policy](#3-do-not-invent-university-policy)
4. [Role Model](#4-role-model)
5. [Multi-Role HOD + Academic Supervisor](#5-multi-role-hod--academic-supervisor)
6. [Coordinator Responsibilities](#6-coordinator-responsibilities)
7. [HOD Responsibilities](#7-hod-responsibilities)
8. [Strict Departmental Data Isolation](#8-strict-departmental-data-isolation)
9. [Student Account Creation / Onboarding](#9-student-account-creation--onboarding)
10. [Academic Supervisor / Staff Onboarding](#10-academic-supervisor--staff-onboarding)
11. [Reusable Bulk Import Framework](#11-reusable-bulk-import-framework)
12. [Excel/CSV Export](#12-excelcsv-export)
13. [Flexible Internship Duration](#13-flexible-internship-duration)
14. [Internship Configuration](#14-internship-configuration)
15. [Daily, Weekly, Monthly and Milestone Reporting](#15-daily-weekly-monthly-and-milestone-reporting)
16. [Daily Logbook](#16-daily-logbook)
17. [Weekly Report](#17-weekly-report)
18. [Monthly / Milestone Reports](#18-monthly--milestone-reports)
19. [Profile Management](#19-profile-management)
20. [Change Password](#20-change-password)
21. [Forgot Password / Account Recovery](#21-forgot-password--account-recovery)
22. [Profile Photo](#22-profile-photo)
23. [Official University Documents](#23-official-university-documents)
24. [University Logo / Branding Configuration](#24-university-logo--branding-configuration)
25. [Official Stamp / Seal](#25-official-stamp--seal)
26. [Digital Signature / Authorized Signature](#26-digital-signature--authorized-signature)
27. [Support Letter](#27-support-letter)
28. [Official Reference Numbers](#28-official-reference-numbers)
29. [Company Acceptance Letter](#29-company-acceptance-letter)
30. [Company Acceptance Verification](#30-company-acceptance-verification)
31. [Company Supervisor Model](#31-company-supervisor-model)
32. [Company Supervisor Acceptance / Evaluation](#32-company-supervisor-acceptance--evaluation)
33. [Clearance Workflow](#33-clearance-workflow)
34. [Stipend / Allowance Information](#34-stipend--allowance-information)
35. [Offline PWA](#35-offline-pwa)
36. [Notifications](#36-notifications)
37. [Evaluation System](#37-evaluation-system)
38. [Final Result](#38-final-result)
39. [Defense](#39-defense)
40. [Document Versioning / Integrity](#40-document-versioning--integrity)
41. [QR Verification](#41-qr-verification)
42. [Profile / Role / Department Security](#42-profile--role--department-security)
43. [Audit Logging](#43-audit-logging)
44. [Search / Filter / Dashboard](#44-search--filter--dashboard)
45. [Analytics](#45-analytics)
46. [Responsive UI / Accessibility](#46-responsive-ui--accessibility)
47. [Frontend Role Switching](#47-frontend-role-switching)
48. [API Design](#48-api-design)
49. [Database Changes](#49-database-changes)
50. [Import / Export Security](#50-import--export-security)
51. [Document Storage Security](#51-document-storage-security)
52. [Company Acceptance + Placement Activation](#52-company-acceptance--placement-activation)
53. [Academic Supervisor Assignment](#53-academic-supervisor-assignment)
54. [Organization Persistence](#54-organization-persistence)
55. [Company Supervisor History](#55-company-supervisor-history)
56. [Student Placement History](#56-student-placement-history)
57. [Report Schedule Generation](#57-report-schedule-generation)
58. [Paper-Based Workflow Mapping](#58-paper-based-workflow-mapping)
59. [Documentation Requirements](#59-documentation-requirements)
60. [Testing Requirements](#60-testing-requirements)
61. [Security Principles](#61-security-principles)
62. [What Must NOT Be Done](#62-what-must-not-be-done)
63. [Implementation Strategy](#63-implementation-strategy)
64. [Database Migration Safety](#64-database-migration-safety)
65. [Frontend Requirements](#65-frontend-requirements)
66. [Official Document UI](#66-official-document-ui)
67. [User Experience for Imports](#67-user-experience-for-imports)
68. [User Experience for Official Documents](#68-user-experience-for-official-documents)
69. [Official Document States](#69-official-document-states)
70. [Data Retention / History](#70-data-retention--history)
71. [Acceptance of This Fixation (Final Report Contents)](#71-acceptance-of-this-fixation-final-report-contents)
72. [Definition of Done](#72-definition-of-done)
73. [Important Final Rule](#73-important-final-rule)

---

## 1. Constraint

> **DO NOT break existing completed functionality merely to implement the new requirements.**

---

## 2. Core Design Principle — Paperless University Workflow

**Central design principle:**

> Replace paper-based internship administration with a digital, controlled, auditable university workflow.

Do not simply create PDF versions of paper forms. Every important paper process should have a corresponding digital **workflow, status, authorization, audit trail, and document/history record**.

| Paper Process | Digital Equivalent |
|---|---|
| Student registration | Digital institutional onboarding / bulk import |
| Placement request | Digital placement request workflow |
| Support letter | Official digital letter + reference number + approval + signature/stamp + QR verification |
| Company acceptance letter | Digital acceptance workflow + signed/stamped upload or approved signing workflow |
| Daily logbook | Digital daily logbook + offline capability |
| Weekly report | Digital weekly report + company supervisor approval |
| Monthly progress report | Digital monthly/milestone report |
| Attendance sheet | Digital attendance |
| Supervision form | Digital academic supervision visit |
| Company evaluation | Digital company evaluation |
| Academic evaluation | Digital academic evaluation |
| Defense score sheet | Digital defense assessment |
| Final grade sheet | Digital final result + controlled Excel export |
| Clearance form | Digital clearance workflow |
| Document verification | QR/public verification |
| Archive | Searchable digital institutional record |
| Communication | In-system notifications, with email/SMS as future/integrated channels |

---

## 3. Do Not Invent University Policy

Some university policies are not yet officially confirmed. Therefore, **do NOT hard-code**:

- Internship duration (not 45 days, 3 months, or 4 months)
- Assumption that every department has the same duration
- 40/20/40 grading weights
- Letter-grade boundaries
- Pass/fail thresholds
- Final-result approval authority (where policy is unresolved)
- Maximum academic supervisor workload (e.g., 3 or 4 students)
- One report frequency for all departments
- Assumption that every official document must use a digital signature

**Instead:** build configurable structures where appropriate and clearly document unresolved policy decisions.

---

## 4. Role Model

The system must support these major roles:

1. **STUDENT**
2. **COMPANY_SUPERVISOR**
3. **ACADEMIC_SUPERVISOR**
4. **COORDINATOR / UIL COORDINATOR**
5. **HOD / HEAD OF DEPARTMENT**

A user must be able to have **multiple roles** (e.g., an instructor who is both HOD and Academic Supervisor) without requiring two separate user accounts. Use the existing multi-role `UserRoleAssignment` architecture if already present.

---

## 5. Multi-Role HOD + Academic Supervisor

Example: User "Dr. X" has roles `HOD` + `ACADEMIC_SUPERVISOR`.

The frontend must provide a **safe role switcher**:

```
Current Role: HOD ▼
 - HOD
 - Academic Supervisor
```

**HOD View:** department management · departmental student data · staff/import management · supervisor assignment approval · department analytics · departmental reports · departmental exports

**Academic Supervisor View:** assigned students · assigned placements · supervision visits · daily/weekly/monthly progress monitoring · academic evaluation · defense participation · final report review where authorized

> **IMPORTANT:** Holding the HOD role must NOT automatically grant Academic Supervisor access to every student. Academic Supervisor access must still be based on an **approved supervisor assignment**. HOD permissions remain department-scoped.

---

## 6. Coordinator Responsibilities

The Coordinator is the institutional/University Internship Program administrator.

> **Correction:** The Coordinator MUST be able to CREATE departments. The prior restriction limiting Coordinator to assigning HODs to existing departments only is incorrect.

**University Structure**
- Create/update departments
- Activate/deactivate departments where appropriate
- Manage department configuration
- Assign/change/deactivate HOD assignment
- View university-wide department information

**HOD Management**
- Create HOD accounts
- Assign HOD to departments
- Manage HOD activation/deactivation
- Preserve historical HOD assignments

**Internship Program**
- Manage organizations, organization contacts, company supervisors
- Manage internship opportunities
- Review/approve/reject placement requests
- Generate support letters
- Review, verify, or reject acceptance documents
- Activate placements
- Propose academic supervisors; manage supervisor workload
- Manage internship configurations
- Manage system-wide analytics, notifications
- Manage official document configuration, audit visibility, import/export where authorized

Coordinator has broad institutional access but must still obey security and authorization rules.

---

## 7. HOD Responsibilities

HOD is a departmental administrator, belonging to **exactly one active department profile** at a time (unless future policy explicitly supports otherwise).

**May include:**
- View/import own department students
- Import academic supervisors for own department
- View/manage departmental internship records
- Review/approve/reject/adjust academic supervisor assignment proposals
- Monitor departmental progress, reports, analytics
- Export departmental records
- Manage departmental academic supervisor information where authorized
- Perform academic supervisor functions if also assigned that role

**HOD MUST NOT:**
- Create departments
- Manage another department
- Access another department's students, placements, grades, or private records without an independent authorized role
- Import students into another department

---

## 8. Strict Departmental Data Isolation

**Core security requirement.** Do not rely on the React frontend to enforce this — the **backend/service/database access layer** must enforce department scope.

- HOD scope must derive from the authenticated user's `HodProfile.departmentId` or equivalent authoritative server-side relation.
- **Never trust a client-provided `departmentId`** to define HOD scope.

The HOD of Computer Science must not access/modify other departments' students, placements, evaluations, final results, defense records, analytics, attendance, supervisor assignments, or private audit information.

**Applies to:** GET, POST, PATCH, PUT, DELETE, bulk import, bulk export, analytics, search, filtering, pagination, dashboard counts, department-specific notifications, audit logs, documents, final results.

Test cross-department access explicitly. Expected behavior: **403 or safe 404** per existing security convention.

---

## 9. Student Account Creation / Onboarding

Students should **not** freely create arbitrary accounts or invent institutional student IDs.

**Preferred workflow:**

```
 HOD / Coordinator institutional data
  → CSV/XLSX import
  → Validation
  → Preview
  → Correction of errors
  → Confirmation
  → Account/profile creation
  → Activation invitation or secure initial password setup
```

**Student data fields:** full name, student ID, email, phone, department, academic year, semester/year level, gender (only if institutionally required), other officially required identifiers.

- Student ID must be validated for uniqueness and institutional format (where configured).
- **Never** put plaintext passwords into Excel/CSV files.

**Activation mechanisms:**
- **Option A:** Secure activation link → student sets password.
- **Option B:** Secure temporary/random initial password → forced password change on first login.

If email/SMS is unavailable, support controlled administrator-issued activation without exposing password hashes/secrets.

---

## 10. Academic Supervisor / Staff Onboarding

Support bulk onboarding via CSV/XLSX with fields: full name, staff ID, email, phone, department, specialization, academic rank/title, active/inactive status.

**Import must support:** validation, duplicate detection, preview, error reporting, confirmation, transaction safety, audit logging.

- HOD can import staff for their own department.
- Coordinator can perform institution-wide import where authorized.
- HOD **must not** import staff into another department.

---

## 11. Reusable Bulk Import Framework

Do not implement five unrelated Excel upload systems — build a **reusable import architecture**.

**Initial import types:** Students · Academic Supervisors/Staff · Organizations/Company Directory · Internship Opportunities (future types addable without redesign).

**General workflow:**

```
Upload → File validation → Header detection → Column mapping → Row validation
  → Duplicate detection → Preview → User confirmation → Transactional import
  → Summary → Error report → Audit record
```

Example summary:
```
Total rows: 250
Created: 238
Warnings: 7
Rejected: 5
```

Provide downloadable/import-error information where appropriate. Never partially corrupt the database — transactional operations must be atomic.

---

## 12. Excel/CSV Export

**Important export areas:** student roster, academic supervisor roster, internship placements, attendance, progress, evaluation results, final grades/results, departmental reports, university-level reports.

Final Grade / Registrar Export example columns:
```
Student ID | Student Name | Department | Organization | Company Score
Academic Score | Defense Score | Final Score | Grade | Status
```

- HOD export must be restricted to their department.
- Coordinator may export university-wide information where authorized.
- Audit important exports where appropriate.

---

## 13. Flexible Internship Duration

Never assume one global internship duration. Each placement must store at least `startDate` and `endDate`; duration is **calculated from actual dates**.

Duration may vary by department, program, academic year, internship configuration, or placement. Illustrative examples only (not policy): 45 days, 2 months, 3 months, 4 months, 1 semester, 12–16 weeks.

---

## 14. Internship Configuration

Create/extend a configurable internship-program configuration concept, defining: department, academic year, duration rules, required report types, reporting frequency, evaluation requirements, required documents, clearance requirements, other program-specific rules.

A placement should associate with the applicable configuration or preserve a **snapshot** of rules for historical consistency — historical placements must not unexpectedly change when a future configuration is edited.

---

## 15. Daily, Weekly, Monthly and Milestone Reporting

Extend the current daily/weekly model to support: **Daily Logbook · Weekly Report · Monthly/Milestone Progress Report · Final Summary/Report**, using a **consistent reporting model** rather than disconnected architectures per type.

Report types: `DAILY`, `WEEKLY`, `MONTHLY`, `MILESTONE`, `FINAL` — required set determined by configuration.

---

## 16. Daily Logbook

Students record daily activities during active internship.

**Support:** date, activities, learning/outcome info (if required), hours (if required), attachments (if supported), draft/edit/delete rules, submission, supervisor review (if configured), offline entry, synchronization.

Preserve and improve the existing offline/PWA architecture rather than replacing it unnecessarily. **Never** store authentication secrets in IndexedDB/offline queues.

---

## 17. Weekly Report

Summarizes daily activities. Status flow:

```
DRAFT → SUBMITTED → COMPANY_REVIEW → APPROVED / RETURNED
```

- Company supervisor reviews/approves/returns for authorized students.
- Academic supervisors monitor for assigned students.
- Reporting day/week boundary must be configurable or policy-driven.

---

## 18. Monthly / Milestone Reports

**Required enhancement.** For longer internships, monthly progress reports must be supported.

Illustrative examples:
- 45-day internship: Milestone report ~Day 30 + Final report at completion
- 3–4 month internship: Month 1, Month 2, Month 3 reports + Final report

Report requirements should derive from **configuration and/or placement duration**, not hard-coded assumptions. Schedule generated from `startDate`, `endDate`, `durationDays`, configured reporting frequency — must handle date changes safely, and historical submitted reports must not disappear when placement dates are corrected.

---

## 19. Profile Management

Expand profile functionality beyond firstName/lastName/phone:

- View/edit allowed profile fields
- Upload/replace/remove profile photo (if policy permits)
- Change password
- Password recovery

**Do not allow editing** of authoritative institutional fields (role, department ownership, student ID, staff ID, HOD assignment) except through an authorized administrative workflow.

---

## 20. Change Password

**Required:** current password, new password, confirm password.

**Requirements:** verify current password · enforce password policy · Argon2id hashing · never store plaintext · audit the action · invalidate/rotate sessions per existing refresh-token model · prevent reuse of current password (if policy requires).

Do not expose password information in API responses.

---

## 21. Forgot Password / Account Recovery

```
Forgot password → identify account → secure one-time token/OTP → verification
  → new password → invalidate existing recovery token → session/security handling
```

Email/SMS integration may be abstracted if no provider currently exists. **Never** reveal account existence in a way that enables enumeration.

**Recovery tokens must be:** random, short-lived, single-use, stored securely/hashed, never placed in ordinary logs.

---

## 22. Profile Photo

**Requirements:** secure file type validation, file size limit, safe storage, generated/controlled filename, no executable uploads, access control, replacement/removal handling, audit where appropriate.

May be used in official documents if document configuration requires — do not auto-add photos to every document without configuration.

---

## 23. Official University Documents

**Potential components:** university logo, university name, college/institute name, department, document title, reference number, date, student information, organization information, authorized official, signature, official stamp/seal, QR verification code.

Templates must be configurable — do not hard-code one university's logo/format deep in application code.

---

## 24. University Logo / Branding Configuration

Coordinator can configure authorized branding assets: university/college/department logo, official name, address/contact, header/footer, document prefix.

- Only authorized users can modify these assets; changes must be auditable.
- Historical official documents must remain reproducible or preserve their issued version even if branding later changes.

---

## 25. Official Stamp / Seal

Support an authorized digital stamp/seal workflow where university policy permits. The stamp must **never** be exposed as a general downloadable image to ordinary users; only issued through an authorized workflow.

**Record:** who authorized it, when, document ID/reference, document version, action.

> Do not claim a digital stamp automatically has legal validity — the university determines which documents may use digital stamps vs. requiring physical stamping.

---

## 26. Digital Signature / Authorized Signature

Support authorized signature workflows where institutionally permitted.

Possible document states: `DRAFT → GENERATED → SUBMITTED_FOR_APPROVAL → APPROVED → SIGNED → STAMPED → ISSUED → REVOKED`

> Do not invent the legal authority of a digital signature. If true cryptographic signatures aren't implemented, do not falsely label an uploaded signature image as "legally certified." Use accurate terminology (e.g., "authorized signature/signature image").

---

## 27. Support Letter

Official workflow, not merely PDF generation:

```
Placement approved → Letter generated → Review/approval → Authorized signature
  → Stamp/seal (where required) → QR generated → Issued
```

Signing authority remains configurable/TBD until confirmed by the university. Letter should contain appropriate branding and official reference number.

---

## 28. Official Reference Numbers

Illustrative example: `KIOT/UIL/112/2018 E.C.` (format must be configurable).

**System must:** avoid duplicates, preserve historical numbers, support sequencing, record issuance, support document versioning, prevent unauthorized manual manipulation.

---

## 29. Company Acceptance Letter

Critical paper-to-digital workflow. Document may contain: company name/address/contact, student name/ID, department/program, internship start/end date, company supervisor name/position, company official name/position, company signature, company stamp/seal, acceptance date.

**Mode A:** Upload an existing signed/stamped acceptance letter.
**Mode B** (if institutionally supported): Complete an approved digital acceptance/signature workflow.

> Do not assume Mode B is legally accepted without university policy confirmation.

---

## 30. Company Acceptance Verification

Uploading a letter does **not** automatically mean it's valid.

```
Submit acceptance → PENDING_REVIEW → Coordinator reviews → VERIFIED or REJECTED
```

If rejected: rejection reason required, document remains historical, corrected document can be resubmitted, previous version must not silently disappear.

Placement activation depends on required acceptance verification rules already defined by the system.

---

## 31. Company Supervisor Model

A company supervisor account belongs to an organization and can supervise multiple students across departments/academic years where authorized.

- Do **NOT** create a new supervisor account per student, or duplicate company records per academic year.
- Organizations are persistent entities.
- If a supervisor leaves: deactivate old account, preserve historical supervision, assign new supervisor if required.
- Company supervisor access restricted to students under their organization/supervisor relationship — never another organization or university.

---

## 32. Company Supervisor Acceptance / Evaluation

Company supervisors can: view authorized students/placements, review weekly reports, record attendance where permitted, complete company evaluations, submit acceptance information, upload signed/stamped acceptance documents, receive notifications.

**Magic-link evaluation security:** opaque random token, short expiration, single-use where appropriate, rate limiting, no sensitive data in URL, no predictable IDs, audit/logging, safe public response.

---

## 33. Clearance Workflow

```
Internship completed → Company clearance → University/department clearance
  → Required documents checked → Final completion
```

Company clearance may include: ID card returned, tools/equipment/property returned, obligations cleared. University clearance requirements are configurable. **Do not invent** specific offices or clearance authorities without university confirmation.

---

## 34. Stipend / Allowance Information

Support stipend/allowance **information only** — not a payroll system.

Organization/opportunity may optionally specify: stipend available (yes/no), amount (if officially provided), frequency, description/notes.

Do not implement actual payroll/payment processing unless explicitly required later. Do not expose private financial information beyond authorized scope.

---

## 35. Offline PWA

At minimum, daily logbook entry must support offline-first operation.

**Requirements:** local draft storage, queued synchronization, clear sync status, retry logic, conflict handling, network state indicator, no auth secrets in IndexedDB, no endless retry on 4xx errors, idempotent successful sync.

**Status values:** `LOCAL_DRAFT`, `QUEUED`, `SYNCING`, `SYNCED`, `FAILED`

---

## 36. Notifications

Preserve the existing centralized notification architecture. Support events including: placement request submitted/reviewed, support letter issued, acceptance submitted/rejected/verified, placement activated, supervisor assignment proposed/approved/rejected, weekly report submitted/returned/approved, evaluation submitted/reviewed/published, defense scheduled, final result calculated, other configured transitions.

> Notifications do not grant resource access — authorization remains server-side.

---

## 37. Evaluation System

Must remain **template/criterion driven** — do not hard-code final weights or grading rules.

**Support:** company evaluation, academic evaluation, defense evaluation, evaluation criteria, max scores, required criteria, workflow states, reviewer/publisher. Score validation must remain server-authoritative.

---

## 38. Final Result

Calculated by the **backend** using persisted configuration — frontend must never calculate the authoritative final grade.

**Potential components:** company evaluation, academic evaluation, defense. Weights come from active configuration.

**Do NOT hard-code:** 40/20/40 or any other weighting, letter grade boundaries, pass/fail thresholds, or approval authority (mark unresolved until confirmed). Preserve existing approved/published result protections.

---

## 39. Defense

Preserve existing functionality: defense session, scheduling, panel members, panel eligibility, scoring, max score from server config, session status, result aggregation, department isolation.

> An HOD who is also an academic supervisor/panel member must still obey panel membership and authorization rules.

---

## 40. Document Versioning / Integrity

Official documents must not silently change after issuance. If important info changes: create a new version, or revoke/reissue per policy.

**Preserve:** old document, reference number, status, timestamp, actor, audit trail.

---

## 41. QR Verification

Official documents (e.g., support letters) support QR verification. Public verification page shows only safe information:

```
Document: Support Letter
Reference: KIOT/UIL/112/2018 E.C.
Status: VERIFIED
Student: [safe display]
Organization: [safe display]
Issued: [date]
```

**Do not expose:** passwords, private contact data, internal DB IDs, confidential grades, unrelated student information. QR tokens must be opaque and secure.

---

## 42. Profile / Role / Department Security

Never trust the frontend for: role, department, student ownership, organization ownership, supervisor assignment, approval authority.

Backend must derive authorization from authenticated identity and DB relationships. Prevent IDOR. Test manipulated IDs and department IDs.

---

## 43. Audit Logging

Auditable institutional actions include: department creation/update, HOD assignment, account creation, bulk import/export, role changes, password/security events, support letter generation/issuance, signature/stamp actions, acceptance verification, placement activation, supervisor assignment, evaluation review/publish, defense changes, final result calculation/recalculation, clearance approval, document revocation.

Audit records preserve actor, action, timestamp, and relevant context **without storing secrets**.

---

## 44. Search / Filter / Dashboard

Provide reusable: tables, search, filters, sorting, pagination, status filters, department filters (where authorized), academic year/semester filters, date ranges, organization filters, supervisor filters.

- HOD filters must never bypass department authorization.
- Coordinator may use broader filters.
- Dashboards use real backend data — do not fabricate statistics.

---

## 45. Analytics

**Potential metrics:** total students, active placements, pending requests, organizations, placements by department/academic year, internship status distribution, report completion, supervisor workload, attendance/progress, evaluation completion, defense completion, final result status, clearance status.

- HOD analytics = own department only.
- Coordinator analytics = university/program level where authorized.

---

## 46. Responsive UI / Accessibility

Preserve the current responsive architecture — all major workflows must work on desktop, tablet, mobile.

**Important mobile workflows:** daily logbook, notifications, approval actions, company supervisor review, student progress.

**Use:** accessible labels, keyboard navigation, focus management, semantic HTML, non-color-only status indicators, loading/error/empty states, confirmation dialogs for destructive/important actions.

---

## 47. Frontend Role Switching

Provide a clear role switcher for multi-role users. The selected role controls UI experience but **never** changes actual security authority — backend continues to authorize every request. Do not store a client-selected role as proof of permission.

---

## 48. API Design

Follow the existing API architecture; do not duplicate endpoints if an existing one can be safely extended.

**Use:** validation, consistent errors, pagination, authorization middleware/service checks, transactions where needed, idempotency for sensitive repeated actions, audit logging.

Maintain API compatibility where practical; document breaking changes clearly and update frontend/tests/docs together.

---

## 49. Database Changes

**Before modifying Prisma schema:**
1. Inspect existing schema
2. Identify whether a model already exists
3. Reuse existing structures when appropriate
4. Avoid duplicate models
5. Create migrations safely
6. Preserve existing data
7. Test migration on a clean database
8. Test existing database upgrade path if practical

**Potential new/extended concepts** (inspect first, add minimum correct design): department configuration, internship configuration, report schedules/types, monthly/milestone reports, profile photo metadata, password recovery tokens, document branding configuration, document signing/stamping metadata, document versions, clearance records, import jobs/import rows, export records where justified.

---

## 50. Import / Export Security

**Requirements:** role authorization, department authorization, file type validation, file size limits, safe parsing, formula injection protection for generated spreadsheets, duplicate handling, transaction safety, audit logging, no plaintext passwords, no secrets in exports.

> Never allow an uploaded spreadsheet to modify another department simply by including a `departmentId` column — server-side authorization remains authoritative.

---

## 51. Document Storage Security

**Requirements:** access control, safe filenames, file type validation, size limits, authorization before download, no predictable private URLs, no sensitive information in public QR verification.

Public document verification must use safe verification tokens rather than exposing storage paths.

---

## 52. Company Acceptance + Placement Activation

Preserve existing workflow:

```
Placement Request → Approval → Placement → Support Letter → Company Acceptance
  → Acceptance Verification → Placement Activation
```

- Students cannot activate their own placement.
- Unverified acceptance documents cannot bypass required activation rules.
- No duplicate active placements where business rules prohibit them.

---

## 53. Academic Supervisor Assignment

Preserve: `Coordinator proposes → HOD reviews → HOD approves/rejects/adjusts`

Supervisor assignments must maintain history. Do not hard-code a 3–4 student maximum — workload should be configurable/policy-driven. Reassignment must not destroy historical supervision records.

---

## 54. Organization Persistence

Organizations are persistent entities. Do **NOT** create "Company 2025", "Company 2026", etc. for the same organization. One organization may host multiple students, departments, academic years, start dates, and supervisors. Historical placements remain linked to the persistent organization.

---

## 55. Company Supervisor History

One supervisor may supervise many students across years. If they leave: deactivate account, preserve historical records, assign new supervisor. Do not delete historical evaluations/reports due to inactive supervisor accounts.

---

## 56. Student Placement History

A student may have multiple historical requests/placements over time. Rejected requests remain historical. If a company rejects a student, the student can submit another request without destroying the previous one.

---

## 57. Report Schedule Generation

If automated, must be **deterministic and safe**, using placement `startDate`, `endDate`, configured reporting frequency, and configured milestones. Avoid duplicate report requirements. If placement dates change, do not destroy completed historical reports.

---

## 58. Paper-Based Workflow Mapping

Before final implementation, document a mapping table of paper artifact → digital equivalent → approval → verification:

| Paper Artifact | Digital Replacement |
|---|---|
| Student registration | Student account/profile |
| Placement request | PlacementRequest workflow |
| Support letter | Official Document + QR |
| Acceptance letter | Acceptance Document + verification |
| Daily logbook | DailyActivity |
| Weekly report | WeeklyReport |
| Monthly report | Monthly/MilestoneReport |
| Attendance sheet | AttendanceRecord |
| Supervisor visit form | SupervisionVisit |
| Company evaluation | Company Evaluation |
| Academic evaluation | Academic Evaluation |
| Defense sheet | DefenseSession/DefenseScore |
| Final grade sheet | FinalResult + Export |
| Clearance paper | Digital Clearance |

This documentation is important for the final university presentation.

---

## 59. Documentation Requirements

Update documentation post-implementation, covering at minimum: architecture, database changes, role matrix, department isolation, multi-role handling, onboarding/import process, reporting configuration, document lifecycle, signature/stamp model, company acceptance workflow, clearance workflow, security model, API changes, frontend routes/features, offline behavior, migration notes, unresolved university policies.

Create/update: `docs/implementation/system-fix.md`

> Do not falsely mark a requirement as implemented if it is only documented.

---

## 60. Testing Requirements

Serious regression testing is required. Do not assume previous tests remain valid after schema changes. **At minimum test:**

- **Authentication** — login, logout, refresh, password change, recovery flow
- **Multi-role** — HOD + Academic Supervisor user, role switcher, backend authorization in both contexts
- **Department** — Coordinator creates department & assigns HOD; HOD cannot create department or access another department
- **Student import** — valid, duplicate, invalid ID, missing fields, cross-department manipulation
- **Staff import** — valid, duplicate, wrong department, unauthorized HOD import
- **Reporting** — daily, weekly, monthly, milestone, differing durations, schedule generation
- **Profile** — update, photo upload, password change, unauthorized field modification
- **Documents** — branding, reference number, signature/stamp workflow, issuance, versioning, QR verification, revoked document
- **Acceptance** — upload, verify, reject, resubmit, signed/stamped document, activation restrictions
- **Clearance** — company clearance, university clearance, authorization, completion dependency
- **Security** — IDOR, role escalation, HOD cross-department access, organization isolation, company supervisor isolation, manipulated IDs, mass assignment, unsafe file upload, public verification data exposure
- **Offline** — create entry offline, reconnect, sync, retry, duplicate prevention, failed sync handling
- **Regression** — all previously accepted stages must remain functional unless an intentional, documented change occurred

---

## 61. Security Principles

**Never weaken existing security to make a feature easier. Preserve:**

Argon2id · JWT access token architecture · hashed refresh sessions · refresh rotation/reuse detection · RBAC · resource ownership checks · department scope · organization scope · Zod validation · Helmet · CORS · rate limiting · audit logging · secure file handling · opaque QR/magic-link tokens · transaction safety · idempotency

> Frontend security is NOT authorization.

---

## 62. What Must NOT Be Done

- Rewrite the entire project unnecessarily
- Replace Prisma with another ORM
- Replace React architecture unnecessarily
- Remove existing working modules or security controls
- Invent university policies
- Hard-code internship duration, final grade weights, letter-grade boundaries, or pass/fail rules
- Give HOD university-wide access
- Allow students to create fake institutional identities
- Store plaintext passwords
- Expose password reset tokens in logs
- Expose private documents publicly
- Expose internal IDs through QR verification unnecessarily
- Make frontend calculations authoritative
- Trust client-provided `departmentId` for HOD authorization
- Create duplicate company records by academic year
- Create duplicate supervisor accounts unnecessarily
- Silently overwrite issued official documents
- Treat a signature image as automatically legally certified
- Claim digital signatures have legal validity without institutional policy
- Add fake dashboard statistics
- Create UI buttons for features with no backend implementation

---

## 63. Implementation Strategy

**First — Complete audit** of: Prisma schema, migrations, backend routes, controllers, services, validators, middleware, authorization helpers, storage, document generation, notification service, frontend routes, components, Zustand stores, API clients, IndexedDB/PWA code, tests, documentation.

**Second — Impact matrix:**
```
Requirement → Database impact → Backend/API impact → Security impact
  → Frontend impact → Documentation impact → Test impact
```

**Third — Implement in safe dependency order** (adjustable if dependency analysis shows a better sequence):

| Order | Area |
|---|---|
| A | University structure / department management |
| B | Multi-role: HOD + Academic Supervisor |
| C | User onboarding/import framework |
| D | Profile/password/photo/recovery |
| E | Internship configuration |
| F | Daily/weekly/monthly/milestone reporting |
| G | Official document/branding/reference/signature/stamp architecture |
| H | Company acceptance enhancement |
| I | Clearance |
| J | Import/export |
| K | UI/UX integration |
| L | Security hardening |
| M | Tests |
| N | Documentation |

---

## 64. Database Migration Safety

For every schema change: create Prisma migration, validate schema, generate Prisma client, test migration, test seed behavior, test existing regression suite.

Do not destroy existing development data unnecessarily. Document any database corruption/environment issues separately rather than hiding them.

---

## 65. Frontend Requirements

**Coordinator:** Departments · HOD management · Internship configurations · Import Center · Export Center · Organizations · Company Supervisors · Opportunities · Placement Requests · Acceptances · Supervisor Assignments · Reports/Monitoring · Evaluations · Defense · Final Results · Documents/branding config (where authorized) · Clearance monitoring · Analytics · Audit Logs

**HOD:** Own Department Dashboard · Students · Staff/Academic Supervisors · Import Center · Supervisor Assignment approvals · Department monitoring/reports/analytics/exports · HOD profile · Academic Supervisor role switch (if applicable)

**Academic Supervisor:** Assigned Students · Placements · Daily/weekly/monthly progress · Supervision visits · Attendance · Academic evaluation · Defense · Final reports

**Company Supervisor:** My Students · Placements · Acceptance · Weekly reports · Attendance · Company evaluation · Documents · Profile

**Student:** Profile · Placement Requests · My Placements · Support Letter · Acceptance status · Daily Logbook · Weekly Reports · Monthly/Milestone Reports · Attendance · Academic supervision status · Evaluations · Defense status · Final Report · Clearance · Final Result · Notifications

---

## 66. Official Document UI

Administrative document configuration interface (where appropriate) with settings for: university logo, header/footer, official name, reference prefix, signature configuration, stamp configuration, document templates.

Do not expose sensitive signing/stamping assets to ordinary users.

---

## 67. User Experience for Imports

Do not make imports a single "Upload" button. Use a guided flow:

1. Select entity
2. Download template
3. Upload file
4. Validate
5. Preview
6. Display errors/warnings
7. Confirm import
8. Progress indicator
9. Result summary
10. Error report

The user should know exactly what happened.

---

## 68. User Experience for Official Documents

The document page should show: document type, status, reference number, issued date, version, signer/approver (where authorized), stamp status, QR verification, download, history/version information (where authorized).

Do not allow unauthorized users to fabricate an official-looking document by downloading a blank template.

---

## 69. Official Document States

Use the existing document architecture where possible. Possible lifecycle:

```
DRAFT → GENERATED → PENDING_REVIEW → APPROVED → SIGNED → STAMPED → ISSUED → REVOKED
```

Do not add unnecessary states if the existing Document model can represent the workflow cleanly.

---

## 70. Data Retention / History

Do not physically delete records needed for institutional history merely because a student graduated, a supervisor left, an HOD changed, department configuration changed, an organization's supervisor changed, or a document was replaced.

Use active/inactive/status/version/history concepts instead.

---

## 71. Acceptance of This Fixation (Final Report Contents)

At the end of implementation, provide a final report containing:

1. Status
2. Requirements implemented
3. Requirements not implemented
4. Database changes
5. Migrations
6. API changes
7. Frontend changes
8. Security changes
9. Document workflow changes
10. Import/export changes
11. Reporting changes
12. Multi-role changes
13. Test results
14. Regression results
15. Build results
16. Known limitations
17. Unresolved university policy questions
18. Files changed
19. Documentation updated

> Do not simply say "complete." Provide measurable evidence.

---

## 72. Definition of Done

- [ ] Coordinator can create/manage departments
- [ ] Coordinator can assign/manage HODs
- [ ] HOD cannot create departments
- [ ] HOD is strictly isolated to their own department
- [ ] HOD can also be Academic Supervisor through multi-role account
- [ ] Role switcher works for multi-role users
- [ ] Backend authorization works independently of frontend role selection
- [ ] Students can be institutionally onboarded through controlled bulk import
- [ ] Academic supervisors/staff can be bulk imported
- [ ] Organizations/opportunities support controlled bulk import where implemented
- [ ] Excel/CSV import has validation, preview, duplicate detection, confirmation, and audit
- [ ] Excel exports are available for authorized data
- [ ] Student profile supports photo
- [ ] Users can change passwords securely
- [ ] Password recovery is implemented or cleanly integrated with an available provider abstraction
- [ ] Internship duration is flexible
- [ ] Placement start/end dates are authoritative
- [ ] Daily reporting works
- [ ] Weekly reporting works
- [ ] Monthly/milestone reporting works
- [ ] Final reporting works
- [ ] Reporting requirements can vary by configuration
- [ ] Official university branding can be configured
- [ ] Official document reference numbers are supported
- [ ] Official document workflow supports approval
- [ ] Signature workflow is represented correctly
- [ ] Stamp/seal workflow is represented correctly
- [ ] Company acceptance supports signed/stamped documents
- [ ] Acceptance documents are verified before required placement activation
- [ ] Document versions/history are preserved
- [ ] QR verification is secure
- [ ] Clearance workflow exists or is implemented according to the approved scope
- [ ] Stipend information can be represented without becoming payroll
- [ ] Offline logbook remains functional
- [ ] Notifications remain functional
- [ ] Existing evaluation/defense/final-result architecture remains functional
- [ ] No unresolved security regression exists
- [ ] Existing accepted-stage regression tests pass
- [ ] New tests cover the new requirements
- [ ] Production frontend build passes
- [ ] Backend validation/tests pass
- [ ] Documentation reflects actual implementation

---

## 73. Important Final Rule

UIMMS must be treated as an **information system**, not merely a collection of React pages and REST endpoints. The implementation must model:

university structure · institutional identity · people · roles · responsibilities · departments · organizations · placements · documents · approvals · signatures · stamps · reporting · supervision · evaluation · defense · clearance · final results · audit history · official verification · data import/export · offline operation

The final product should let a university move from fragmented paper-based internship administration toward a centralized digital process while preserving institutional controls, history, security, and accountability.

**Process order:**

```
DO NOT START BY CODING RANDOM FEATURES.

1. FIRST audit the current system.
2. THEN produce the impact matrix.
3. THEN implement the required changes.
4. THEN test everything.
5. THEN update documentation.
```

- If a requirement cannot be safely implemented because university policy is unknown: **do not invent the policy** — implement a configurable structure and clearly report the unresolved decision.
- If an existing implementation already satisfies a requirement: **do not rebuild it** — verify, test, and preserve it.
- If a requirement requires a database migration: create a proper migration and regression-test it.
- If a requirement conflicts with an existing business rule: **stop and report the conflict** before making a destructive change.

**Final output:** Provide a detailed implementation report and stop.