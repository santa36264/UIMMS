# UIMMS API Endpoint Catalog

Stage 05 — API Specification & Contract Design.

This is the authoritative endpoint catalog. Every endpoint specifies method, path,
authorization, purpose, parameters, request body, response, and errors. All paths are
relative to base `/api/v1`. The schema (`server/prisma/schema.prisma`) is the source of truth
for fields. Implementation is a later stage.

Conventions:

- **Auth level** uses terms from [authorization.md](/docs/api/authorization.md)
  (`PUBLIC`, `AUTHENTICATED`, role names, `COORDINATOR, HOD`).
- **Errors** list the most relevant codes; see [errors.md](/docs/api/errors.md) for full status policy.
- Collection responses are paginated ([pagination.md](/docs/api/pagination.md)).
- `NEEDS UNIVERSITY CONFIRMATION` items are not invented — referenced as configurable/pending.

---

## AUTH

### POST /auth/login

- **Auth:** PUBLIC. **Purpose:** authenticate and return tokens.
- **Body:** `{ email: string, password: string }`.
- **Response 200:** `{ success, message, data: { accessToken, refreshToken, tokenType, expiresIn, user: { id, firstName, lastName, email, roles } } }`.
- **Errors:** 400, 401 (`UNAUTHORIZED`), 429.
- See [authentication.md](/docs/api/authentication.md). Never returns `passwordHash`.

### POST /auth/refresh

- **Auth:** PUBLIC (valid refresh token required). **Purpose:** mint new access token.
- **Body:** `{ refreshToken }`. **Response 200:** tokens. **Errors:** 400, 401, 429.

### POST /auth/logout

- **Auth:** AUTHENTICATED. **Purpose:** end session/invalidate token.
- **Response 204** (or 200). **Errors:** 401.

### GET /auth/me

- **Auth:** AUTHENTICATED. **Purpose:** current user identity + roles.
- **Response 200:** `data: { id, firstName, lastName, email, roles, isActive }`. **Errors:** 401.

---

## USERS

### GET /users/me

- **Auth:** AUTHENTICATED (own record). **Purpose:** current user's profile.
- **Response 200:** `data: { id, firstName, lastName, email, phone, isActive, roles, profile: { studentProfile?|companySupervisorProfile?|academicSupervisorProfile? } }`.
- No `passwordHash` or auth secrets. **Errors:** 401.

### PATCH /users/me

- **Auth:** AUTHENTICATED (own record). **Purpose:** update own allowed profile fields.
- **Body (allowlist):** `{ firstName?, lastName?, phone?, password? }` (+ role-appropriate
  profile fields). Password, if changed, is re-hashed server-side; never returned.
- **Response 200:** updated user (no secrets). **Errors:** 400, 401, 422.

---

## DEPARTMENTS

- UIMMS manages internship participation of departments; it does **not** govern creation of
  academic departments. Ordinary students cannot modify departments.

### GET /departments

- **Auth:** AUTHENTICATED. **Purpose:** list departments.
- **Params:** `search`, `page`, `limit`, `sortBy=name|createdAt`, `sortOrder`.
- **Response 200:** paginated departments `{ id, name, code, description, isActive }`. **Errors:** 401, 422.

### GET /departments/:id

- **Auth:** AUTHENTICATED. **Purpose:** get a department. **Errors:** 401, 404, 422.

Management endpoints (COORDINATOR, HOD) may be added for `POST`/`PATCH` if the program needs
to record departments that participate in internships; currently the model is present and
management is `COORDINATOR, HOD` only.

---

## ACADEMIC YEARS

### GET /academic-years

- **Auth:** AUTHENTICATED. **Purpose:** list academic years (historical preserved).
- **Params:** `isActive`, `page`, `limit`, `sortBy=name|createdAt`.
- **Response 200:** paginated `{ id, name, startDate, endDate, isActive }`. **Errors:** 401, 422.

### GET /academic-years/:id

- **Auth:** AUTHENTICATED. **Errors:** 401, 404, 422.

Management (`POST`/`PATCH`, COORDINATOR, HOD) for creating/editing years; years are preserved
historically, not deleted.

---

## SEMESTERS

### GET /semesters

- **Auth:** AUTHENTICATED. **Purpose:** list semesters.
- **Params:** `academicYearId` (filter), `isActive`, `page`, `limit`.
- **Response 200:** paginated `{ id, name, academicYearId, startDate, endDate, isActive }`. **Errors:** 401, 422.

Management (`POST`/`PATCH`, COORDINATOR, HOD) optional.

---

## ORGANIZATIONS

Organization is a **persistent** real-world entity — one record per organization (never
"ABD 2025" / "ABD 2026").

### GET /organizations

- **Auth:** AUTHENTICATED. **Purpose:** list/search organizations.
- **Params:** `search`, `city`, `type` (OrganizationType: COMPANY|NGO|GOVERNMENT|OTHER),
  `isActive`, `page`, `limit`, `sortBy=name|city|createdAt`, `sortOrder`.
- **Response 200:** paginated `{ id, name, legalName?, organizationType, industry?, address?,
  city?, region?, country?, phone?, email?, website?, description?, isVerified, isActive }`.
- **Errors:** 401, 422.

### GET /organizations/:id

- **Auth:** AUTHENTICATED (or broader org lookup). **Purpose:** get one organization.
- **Errors:** 401, 404, 422.

### POST /organizations

- **Auth:** COORDINATOR, HOD. **Purpose:** create a persistent organization.
- **Body (Zod, allowlist):** `{ name (required), legalName?, organizationType (default COMPANY),
  industry?, address?, city?, region?, country? (default "Turkey"), phone?, email?, website?,
  description? }`. `isVerified`/`isActive` default `false`/`true` (server-side).
- **Response 201:** created organization. **Errors:** 400, 401, 403, 422.

### PATCH /organizations/:id

- **Auth:** COORDINATOR, HOD. **Purpose:** update organization (persistent; never duplicated).
- **Body:** same allowlist (partial). `isActive` toggle supported.
- **Response 200.** **Errors:** 400, 401, 403, 404, 422.

Search is safe and validated (parameterized contains). Do not invent extra fields
(e.g. a "year" field) — a separate `disambiguation`/duplicate-search for real orgs may be
added to avoid duplicates, but not required now.

---

## ORGANIZATION CONTACTS

Contacts are **not automatically system users**.

### GET /organizations/:id/contacts

- **Auth:** AUTHENTICATED (org-scoped). **Purpose:** list contacts.
- **Params:** `isActive`, `page`, `limit`. **Response 200:** `{ id, organizationId, name,
  jobTitle?, email?, phone?, isPrimary, isActive }`. **Errors:** 401, 403, 404, 422.

### POST /organizations/:id/contacts

- **Auth:** COORDINATOR, HOD (or org-related admin). **Purpose:** add a contact.
- **Body:** `{ name (required), jobTitle?, email?, phone?, isPrimary? }`.
- **Response 201.** **Errors:** 400, 401, 403, 404, 422.

### PATCH /organizations/:id/contacts/:contactId

- **Auth:** COORDINATOR, HOD. **Purpose:** update a contact.
- **Body:** same allowlist (partial). **Response 200.** **Errors:** 400, 401, 403, 404, 422.

---

## COMPANY SUPERVISORS

Company supervisors are persistent users. The API does **not** create one supervisor account
per student. A supervisor may supervise many students.

### GET /company-supervisors

- **Auth:** AUTHENTICATED (role-scoped). **Purpose:** list company supervisor profiles.
- **Params:** `organizationId`, `isActive`, `search`, `page`, `limit`.
- **Response 200:** paginated `{ id, userId, firstName, lastName, email, organizationId,
  organizationName, jobTitle, isPrimary, isActive }`. **Errors:** 401, 422.

### GET /company-supervisors/:id

- **Auth:** AUTHENTICATED (list/own scope). **Purpose:** get one supervisor profile.
- **Errors:** 401, 403, 404, 422.

### POST /company-supervisors

- **Auth:** COORDINATOR, HOD. **Purpose:** register a company supervisor account (User +
  CompanySupervisorProfile in a transaction).
- **Body:** `{ firstName, lastName, email, organizationId, jobTitle?, isPrimary?,
  temporaryPassword? }`.
- **Response 201:** created profile (no password). **Errors:** 400, 401, 403, 409 (duplicate
  email), 422.

### PATCH /company-supervisors/:id

- **Auth:** COORDINATOR, HOD. **Purpose:** update profile (jobTitle, isPrimary, organization).
- **Response 200.** **Errors:** 400, 401, 403, 404, 422.

### PATCH /company-supervisors/:id/status

- **Auth:** COORDINATOR, HOD. **Purpose:** activate/deactivate (`isActive`).
- **Body:** `{ isActive: boolean }`.
- **Behavior:** deactivation does **not** delete the supervisor or any historical placements/
  evaluations/audit history. **Response 200.** **Errors:** 400, 401, 403, 404, 422.

### GET /company-supervisors/me

- **Auth:** COMPANY_SUPERVISOR (own). **Purpose:** own supervisor profile.
- **Response 200:** own profile + linked organization. **Errors:** 401, 403, 404.

### GET /company-supervisors/me/students

- **Auth:** COMPANY_SUPERVISOR (own org placements only). **Purpose:** students the supervisor
  is authorized to supervise.
- **Response 200:** paginated students on placements where `companySupervisorId = own` profile.
- **Scope:** only authorized placement relationships; never unrelated organizations or other
  universities (all are one university by design, but only own-org placement students are shown).
- **Errors:** 401, 403, 422.

### GET /company-supervisors/me/placements

- **Auth:** COMPANY_SUPERVISOR (own). **Purpose:** placements the supervisor is responsible for.
- **Response 200:** paginated placements (`companySupervisorId = own`). **Errors:** 401, 403, 422.

### Company Supervisor History (inactive)

- An inactive supervisor cannot perform new active operations (new evaluations, acceptances,
  status changes) → `403 FORBIDDEN`.
- Historical placements/evaluations/audit remain visible to authorized staff; the supervisor's
  own read access persists where scoped.

---

## OPPORTUNITIES

Do not assume every placement comes from an opportunity.

### GET /opportunities

- **Auth:** AUTHENTICATED. **Purpose:** list published internship opportunities.
- **Params:** `organizationId`, `departmentId`, `status`, `search`, `page`, `limit`,
  `sortBy=title|startDate|createdAt`.
- **Response 200:** paginated `{ id, organizationId, title, description?, departmentId?,
  availableSlots, startDate, endDate, applicationDeadline?, status }`. **Errors:** 401, 422.

### GET /opportunities/:id

- **Auth:** AUTHENTICATED. **Errors:** 401, 404, 422.

### POST /opportunities

- **Auth:** COORDINATOR, HOD (and optionally COMPANY_SUPERVISOR for their own org).
- **Body:** `{ organizationId, title (required), description?, departmentId?, availableSlots
  (min 1, default 1), startDate, endDate, applicationDeadline?, status (default "OPEN") }`.
- **Response 201.** **Errors:** 400, 401, 403, 404, 422.

### PATCH /opportunities/:id

- **Auth:** COORDINATOR, HOD. **Purpose:** update an opportunity. **Response 200**.
- **Errors:** 400, 401, 403, 404, 422.

---

## PLACEMENT REQUESTS

Supports both opportunity-based and student-found requests. A student-found organization does
**not** require an opportunity.

### POST /placement-requests

- **Auth:** STUDENT (own).
- **Purpose:** create a placement request.
- **Body (two modes):**
  - Opportunity-based: `{ academicYearId, departmentId, opportunityId, reason? }`
  - Student-found: `{ academicYearId, departmentId, organizationId, reason? }`
- `organizationId` is always set (from opportunity or from the student-found selection).
- **Response 201:** `{ id, studentId, organizationId, academicYearId, requestedDepartmentId,
  reason?, status (DRAFT/SUBMITTED), submittedAt?, ... }`.
- **Errors:** 400, 401, 403, 404, 422.

### GET /placement-requests

- **Auth:** STUDENT (own) / COORDINATOR, HOD (all).
- **Params (student):** implicitly own records.
- **Params (staff):** `status`, `academicYearId`, `organizationId`, `departmentId`, `studentId`,
  `page`, `limit`.
- **Response 200:** paginated, including historical (rejected) requests. **Errors:** 401, 403, 422.

### GET /placement-requests/:id

- **Auth:** STUDENT (own) / COORDINATOR, HOD. **Errors:** 401, 403, 404, 422.

### PATCH /placement-requests/:id

- **Auth:** STUDENT (own DRAFT/SUBMITTED to edit) / COORDINATOR, HOD (review/approve).
- **Body (student):** editable request fields.
- **Body (staff):** `{ status?, rejectionReason? }` for workflow (see [workflows.md](/docs/api/workflows.md)).
- **Response 200.** **Errors:** 400, 401, 403, 404, 409, 422.

### Placement Request History

- Historical requests (Request A rejected, Request B approved) remain retrievable via
  `GET /placement-requests` (filter by `status`) and `GET /placement-requests/:id`.
- Never replaced or deleted by the API.

---

## PLACEMENTS

Placement is the central internship entity.

### GET /placements

- **Auth:** AUTHENTICATED (role-scoped).
- **Student:** own placements only. **Company supervisor:** own-org placements.
  **Academic supervisor:** assignments. **Coordinator/HOD:** all / filtered.
- **Params:** `studentId`, `academicYearId`, `semesterId`, `departmentId`, `organizationId`,
  `companySupervisorId`, `status`, `placementSource`, `dateFrom`, `dateTo`, `search`,
  `page`, `limit`, `sortBy=startDate|expectedEndDate|status|createdAt`, `sortOrder`.
- **Response 200:** paginated placements (see fields below). **Errors:** 401, 422.

### GET /placements/:id

- **Auth:** AUTHENTICATED (ownership/scope). **Purpose:** get a placement.
- **Response 200:** `{ id, studentId, organizationId, academicYearId, semesterId?, departmentId,
  companySupervisorId?, opportunityId?, startDate, expectedEndDate, actualEndDate?, status,
  placementSource, approvedAt?, completedAt?, createdAt, updatedAt,
  organization, student, department, academicYear, companySupervisor? }`.
- **Errors:** 401, 403, 404, 422.

### POST /placements

- **Auth:** COORDINATOR, HOD. **Purpose:** create a placement (typically from an approved
  request or directly).
- **Body (allowlist):** `{ studentId, organizationId, academicYearId, semesterId?, departmentId,
  companySupervisorId?, opportunityId?, placementSource, status (default DRAFT), startDate,
  expectedEndDate, actualEndDate? }`. Approval/complete fields are server-set.
- **Response 201.** **Errors:** 400, 401, 403, 404, 409 (duplicate), 422.

### PATCH /placements/:id

- **Auth:** COORDINATOR, HOD. **Purpose:** update non-status placement fields.
- **Body:** allowlist of editable fields (dates, supervisor, organization, etc.).
- **Response 200.** **Errors:** 400, 401, 403, 404, 409, 422.

---

## PLACEMENT STATUS

### POST /placements/:id/status

- **Auth:** COORDINATOR, HOD (also STUDENT own for WITHDRAWN).
- **Purpose:** controlled transition (see [workflows.md](/docs/api/workflows.md)).
- **Body:** `{ status, reason? }`.
- **Behavior:** validates transition matrix, updates placement status, appends
  `PlacementStatusHistory` atomically (transaction), writes audit log.
- **Response 200:** updated placement + new history entry. **Errors:** 400, 401, 403, 404, 422.

### GET /placements/:id/status-history

- **Auth:** placement-scoped.
- **Purpose:** full immutable transition history.
- **Response 200:** `data: [ { id, fromStatus?, toStatus, changedByUserId, changedByName,
  reason?, changedAt } ]` ordered by `changedAt`. History is never overwritten.
- **Errors:** 401, 403, 404, 422.

---

## SUPPORT LETTERS

### POST /placements/:id/support-letter

- **Auth:** COORDINATOR, HOD. **Purpose:** generate a support letter for an approved placement.
- **Body:** `{ }` (generated server-side) — system sets `letterNumber`, `qrToken`, `issueDate`, `generatedByUserId`.
- **Response 201:** `{ id, placementId, letterNumber, issueDate, generatedAt,
  generatedByUserId, qrToken, status }`.
- **Duplicate:** if a support letter already exists for the placement → `409 CONFLICT`.
- **Regeneration:** not defined in this stage (ADR-API-08); a second letter requires an explicit
  later decision. **Errors:** 400, 401, 403, 404, 409, 422.

### GET /placements/:id/support-letter

- **Auth:** placement-scoped. **Purpose:** retrieve the placement's support letter (metadata;
  does not render QR). **Errors:** 401, 403, 404, 422.

---

## PUBLIC SUPPORT LETTER VERIFICATION

### GET /public/support-letters/:verificationCode

- **Auth:** PUBLIC (no university account needed).
- **Purpose:** verify a support letter's authenticity for a public verifier.
- **Identifier:** `verificationCode` is the **letter**'s verification identity. The schema has
  a unique `qrToken` as well as unique `letterNumber`. Per the architecture
  ([architecture.md §10](/docs/architecture.md)) the endpoint verifies against the unique
  `qrToken` (the opaque verification identifier embedded in the QR) — see ADR-API-09.
  The `letterNumber` is the human-facing serial; it is not the verification secret.
- **Response 200 (valid):** safe subset only — `{ valid: true, letterNumber, placementStatus,
  organization, issueDate }`. **No** passwords, no private student PII, no internal notes,
  no document bytes, no raw `qrToken` echo.
- **Response 200 (not found):** `{ valid: false }` (do not reveal why).
- **Errors:** 400, 404 (generic), 422, 429 (rate-limited).

---

## SUPERVISOR ASSIGNMENTS

### GET /supervisor-assignments

- **Auth:** AUTHENTICATED (role-scoped).
- **Params:** `academicYearId`, `departmentId`, `academicSupervisorId`, `placementId`,
  `status`, `page`, `limit`.
- **Purpose:** list assignments (including historical rows after reassignment).
- **Response 200:** paginated `{ id, placementId, academicSupervisorId, assignedByUserId,
  approvedByUserId?, status, assignedAt, approvedAt?, notes?, ... }`.
- **Errors:** 401, 422.

### GET /supervisor-assignments/:id

- **Auth:** scoped. **Errors:** 401, 403, 404, 422.

### POST /supervisor-assignments

- **Auth:** COORDINATOR. **Purpose:** propose an academic supervisor for a placement.
- **Body:** `{ placementId, academicSupervisorId, notes? }`. Status set to `PROPOSED`, actor = coordinator.
- **Response 201.** **Errors:** 400, 401, 403, 404, 409, 422.

### PATCH /supervisor-assignments/:id

- **Auth:** HOD (review) and coordinator (edit proposal).
- **HOD body:** `{ status: "APPROVED" | "REJECTED" | "CANCELLED" }` → sets `approvedByUserId`, `approvedAt`.
- **Response 200.** **Errors:** 400, 401, 403, 404, 422.

### Supervisor Reassignment

### POST /placements/:id/supervisor-reassignment

- **Auth:** COORDINATOR. **Purpose:** reassign a placement to a new academic supervisor.
- **Body:** `{ academicSupervisorId, reason? }`.
- **Behavior:** marks the old (current) assignment `CANCELLED` (historical, not deleted),
  creates a new `PROPOSED` assignment, transactional. New assignment becomes active only after
  HOD approval. **Response 201.** **Errors:** 400, 401, 403, 404, 409, 422.

### Supervisor Workload

- Reviewed via `GET /supervisor-assignments?academicYearId=...&departmentId=...` and
  `GET /dashboard/academic-supervisor` / `GET /analytics/supervisors`.
- Workload is **computed from actual assignments** (count of `APPROVED` assignments per
  supervisor/academic-year). A universal hard-coded limit (e.g. 3 or 4 students) is **not**
  present; workload limits are `CONFIGURABLE` (pending confirmation) — ADR-API-10.

---

## ACTIVITIES (Daily Logbook)

### GET /placements/:id/activities

- **Auth:** placement-scoped (student own / supervisor/coordinator).
- **Params:** `from`, `to`, `status`, `page`, `limit`, `sortBy=activityDate|createdAt`.
- **Response 200:** paginated `{ id, placementId, activityDate, weekNumber, activities,
  skillsCompetencies?, challenges?, studentReflection?, status, submittedAt?, reviewedAt?,
  reviewedByUserId?, ... }`.
- **Errors:** 401, 403, 404, 422.

### POST /placements/:id/activities

- **Auth:** STUDENT (own placement). **Purpose:** create a daily activity.
- **Body:** `{ activityDate (date), weekNumber (int), activities (text), skillsCompetencies?,
  challenges?, studentReflection?, status (default DRAFT), clientGeneratedId? }`.
- **Response 201.** **Errors:** 400, 401, 403, 404, 409, 422.

### PATCH /activities/:id

- **Auth:** STUDENT (own, DRAFT/editable) / academic supervisor (review: status + review fields).
- **Body:** editable activity fields / review fields (`status`, `reviewedByUserId`,
  `reviewedAt` server-set). **Response 200.** **Errors:** 400, 401, 403, 404, 422.

### Offline Synchronization

### POST /activities/sync

- **Auth:** STUDENT (own). **Purpose:** batch-sync offline daily activities from the PWA.
- **Body:** `{ items: [ { clientGeneratedId, placementId, activityDate, weekNumber,
  activities, ... , updatedAt } ] }`.
- **Behavior — idempotent** (see [idempotency](/docs/api/README.md) and ADR-API-05):
  - A `clientGeneratedId` (UUID the client generated offline) is stored/mapped so a queued
    record already present is **not** inserted twice.
  - The server returns, per item, the server id and a status (`created` | `exists` | `conflict`).
  - Server remains source of truth: offline data still passes server validation/authorization.
- **Response 200:** `data: { results: [ { clientGeneratedId, status, id? } ] }`.
- **Errors:** 400, 401, 403, 409, 422.

---

## WEEKLY REPORTS

### GET /placements/:id/weekly-reports

- **Auth:** placement-scoped. **Purpose:** list weekly reports.
- **Params:** `status`, `page`, `limit`, `sortBy=weekNumber|weekStartDate`.
- **Response 200:** paginated `{ id, placementId, weekNumber, weekStartDate, weekEndDate,
  summary, learningOutcomes?, challenges?, studentReflection?, submittedAt?, reviewedAt?, ... }`.
- **Errors:** 401, 403, 404, 422.

### POST /placements/:id/weekly-reports

- **Auth:** STUDENT (own placement). **Purpose:** create weekly report for a specific week.
- **Body:** `{ weekNumber, weekStartDate, weekEndDate, summary, learningOutcomes?, challenges?,
  studentReflection?, submittedAt? }`.
- **Duplicate:** a second report for the same `(placementId, weekNumber)` → `409 CONFLICT`
  (DB unique enforces; API maps P2002).
- **Response 201.** **Errors:** 400, 401, 403, 404, 409, 422.

### PATCH /weekly-reports/:id

- **Auth:** STUDENT (own) / academic supervisor (review). **Purpose:** update/review.
- **Response 200.** **Errors:** 400, 401, 403, 404, 409, 422.

---

## ATTENDANCE

No biometric attendance.

### GET /placements/:id/attendance

- **Auth:** placement-scoped. **Purpose:** list attendance records.
- **Params:** `from`, `to`, `status`, `page`, `limit`, `sortBy=attendanceDate`.
- **Response 200:** paginated `{ id, placementId, attendanceDate, status, notes?,
  recordedByUserId, ... }`. **Errors:** 401, 403, 404, 422.

### POST /placements/:id/attendance

- **Auth:** COORDINATOR, HOD, ACADEMIC_SUPERVISOR (assigned) / company supervisor for own placement.
- **Body:** `{ attendanceDate, status (PRESENT|ABSENT|LATE|EXCUSED), notes? }`.
- **Duplicate:** same `(placementId, attendanceDate)` → `409 CONFLICT`.
- **Response 201.** **Errors:** 400, 401, 403, 404, 409, 422.

### PATCH /attendance/:id

- **Auth:** as POST. **Purpose:** update attendance. **Response 200.** **Errors:** 400, 401, 403, 404, 409, 422.

---

## SUPERVISION VISITS

### GET /placements/:id/visits

- **Auth:** placement-scoped. **Purpose:** list supervision visits.
- **Params:** `from`, `to`, `visitType`, `page`, `limit`.
- **Response 200:** paginated `{ id, placementId, academicSupervisorId, visitDate, visitType,
  location?, summary?, findings?, recommendations?, studentPresent, companySupervisorPresent, ... }`.
- **Errors:** 401, 403, 404, 422.

### POST /placements/:id/visits

- **Auth:** ACADEMIC_SUPERVISOR (assigned). **Purpose:** record a visit.
- **Body:** `{ academicSupervisorId (= own), visitDate, visitType (PHYSICAL|PHONE|ONLINE|OTHER),
  location?, summary?, findings?, recommendations?, studentPresent?, companySupervisorPresent? }`.
- **Location only as supported by the schema (no GPS/geofencing).**
- **Response 201.** **Errors:** 400, 401, 403, 404, 422.

### PATCH /visits/:id

- **Auth:** ACADEMIC_SUPERVISOR (author). **Purpose:** update a visit. **Response 200.**
- **Errors:** 400, 401, 403, 404, 422.

---

## DOCUMENTS

File uploads: see [file-uploads.md](/docs/api/file-uploads.md).

### GET /placements/:id/documents

- **Auth:** placement-scoped. **Purpose:** list placement documents (metadata).
- **Params:** `type`, `status`, `page`, `limit`.
- **Response 200:** paginated `{ id, placementId, type, fileName, mimeType, fileSize, uploadedByUserId,
  uploadedAt, status, verifiedAt?, verifiedByUserId?, rejectionReason?, ... }` (no `filePath`
  bytes; metadata only). **Errors:** 401, 403, 404, 422.

### POST /placements/:id/documents

- **Auth:** permitted uploader (student own / coordinator). **Purpose:** upload a document.
- **Multipart/form-data:** `type`, `file` (validated MIME/size/extension).
- **Response 201:** document metadata (server-generated safe `filePath`). **Errors:** 400, 401,
  403, 404, 413, 415, 422.

### GET /documents/:id

- **Auth:** placement-scoped. **Purpose:** download a document (authorized stream).
- **Errors:** 401, 403, 404, 422.

### PATCH /documents/:id

- **Auth:** COORDINATOR, HOD (verification/review) / uploader (metadata on editable docs).
- **Body (verify):** `{ status: "VERIFIED" | "REJECTED", rejectionReason? }` sets verified fields.
- **Response 200.** **Errors:** 400, 401, 403, 404, 409, 422.

---

## FINAL REPORTS

`FinalReportStatus`: `DRAFT, SUBMITTED, UNDER_REVIEW, APPROVED, REVISION_REQUIRED, REJECTED`.

### GET /placements/:id/final-report

- **Auth:** placement-scoped. **Purpose:** get the placement's final report workflow record.
- **Response 200:** `{ id, placementId, documentId?, status, submittedAt?, reviewedByUserId?,
  reviewedAt?, comments?, ... }`. **Errors:** 401, 403, 404, 422.

### POST /placements/:id/final-report

- **Auth:** STUDENT (own placement). **Purpose:** create/submit final report (attach final
  report document, set `SUBMITTED`). One per placement → duplicate `409`.
- **Response 201.** **Errors:** 400, 401, 403, 404, 409, 422.

### PATCH /final-reports/:id

- **Auth:** COORDINATOR, HOD, ADVISOR (review) / student (draft edits).
- **Body (review):** `{ status, comments?, reviewedByUserId?, reviewedAt? }` (staff-set).
- **Response 200.** **Errors:** 400, 401, 403, 404, 422.

---

## COMPANY EVALUATIONS

### GET /placements/:id/company-evaluation

- **Auth:** COORDINATOR, HOD; COMPANY_SUPERVISOR (own placement).
- **Purpose:** get the company evaluation for a placement (with criteria/scores).
- **Response 200:** `{ id, placementId, evaluationType: "COMPANY", evaluationTemplateId,
  companySupervisorId?, evaluatorUserId?, totalScore?, comments?, status, submittedAt?, scores: [...] }`.
- **Errors:** 401, 403, 404, 422.

### POST /placements/:id/company-evaluation

- **Auth:** COMPANY_SUPERVISOR (own placement) / magic-link token (see access modes).
- **Purpose:** create + submit a company evaluation for a placement.
- **Body:** `{ evaluationTemplateId, scores: [ { criterionId, score, comment? } ], comments?, status }`.
- **Validation:** `score >= 0` and `score <= criterion.maxScore` (service layer, see ADR-DB-03);
  duplicate `(evaluationId, criterionId)` prevented (DB, → `409`).
- **Response 201.** **Errors:** 400, 401, 403, 404, 409, 422.

### PATCH /company-evaluations/:id

- **Auth:** allowed evaluator/administrator. **Purpose:** update/submit scores.
- **Response 200.** **Errors:** 400, 401, 403, 404, 409, 422.

### Company Evaluation Access Modes

Both modes are defined (the architecture supports a registered account and a secure
passwordless token, [architecture.md §13](/docs/architecture.md)) — ADR-API-06:

1. **Registered company supervisor account** (authenticated via `/auth/login`);
   authorized when they are the placement's `companySupervisorId`.
2. **Secure passwordless magic-link/token**: a time-limited, cryptographically random,
   single-use token tied to the specific evaluation/placement. Returns the evaluation form
   without exposing credentials; invalidated after use/expiry. Token **delivery is not
   implemented** in this stage.

---

## ACADEMIC EVALUATIONS

### GET /placements/:id/academic-evaluation

- **Auth:** COORDINATOR, HOD; ACADEMIC_SUPERVISOR (assigned to the placement).
- **Purpose:** get the academic evaluation (with scores).
- **Response 200:** as company evaluation but `evaluationType: "ACADEMIC"`,
  `academicSupervisorId` set. **Errors:** 401, 403, 404, 422.

### POST /placements/:id/academic-evaluation

- **Auth:** ACADEMIC_SUPERVISOR (assigned). **Purpose:** create + submit.
- **Body:** `{ evaluationTemplateId, scores: [...], comments?, status }`.
- **Validation:** same score rules as company; identifies the correct academic supervisor.
- **Response 201.** **Errors:** 400, 401, 403, 404, 409, 422.

### PATCH /academic-evaluations/:id

- **Auth:** allowed evaluator/administrator. **Response 200.** **Errors:** 400, 401, 403, 404, 409, 422.

---

## DEFENSE

### GET /defense-sessions

- **Auth:** AUTHENTICATED (scoped). **Purpose:** list defense sessions.
- **Params:** `academicYearId`, `departmentId`, `status`, `page`, `limit`.
- **Response 200:** paginated `{ id, academicYearId, departmentId, defenseDate, location?,
  status, ... }`. **Errors:** 401, 422.

### GET /defense-sessions/:id

- **Auth:** scoped. **Purpose:** get a session + panel + scores. **Errors:** 401, 403, 404, 422.

### POST /defense-sessions

- **Auth:** COORDINATOR, HOD. **Purpose:** schedule a defense session.
- **Body:** `{ academicYearId, departmentId, defenseDate, location? }`.
- **Response 201.** **Errors:** 400, 401, 403, 404, 422.

### PATCH /defense-sessions/:id

- **Auth:** COORDINATOR, HOD. **Purpose:** update session / status (SCHEDULED→IN_PROGRESS→COMPLETED/CANCELLED).
- **Response 200.** **Errors:** 400, 401, 403, 404, 422.

### Panel management

### GET /defense-sessions/:id/panel

- **Auth:** scoped. **Purpose:** list panel members. **Response 200.** **Errors:** 401, 403, 404.

### POST /defense-sessions/:id/panel

- **Auth:** COORDINATOR, HOD. **Purpose:** add a panel member (User + role).
- **Body:** `{ userId, role }`. **Response 201.** **Errors:** 400, 401, 403, 404, 409, 422.

### Defense scores

### GET /defense-sessions/:id/scores

- **Auth:** scoped. **Purpose:** list individual panel scores (multiple students).
- **Response 200:** `[ { id, defenseSessionId, placementId, panelMemberId, score, comments?, ... } ]`.
- **Errors:** 401, 403, 404.

### POST /defense-sessions/:id/scores

- **Auth:** panel member (AUTHENTICATED) / coordinator. **Purpose:** submit a score for a
  placement by a panel member.
- **Body:** `{ placementId, panelMemberId, score, comments? }`.
- **Validation:** `score >= 0` (defense rubric max per panel convention pending;
  `NEEDS UNIVERSITY CONFIRMATION`). Supports multiple panel members / multiple students.
- **Response 201.** **Errors:** 400, 401, 403, 404, 409, 422.

---

## FINAL RESULTS

### GET /placements/:id/final-result

- **Auth:** placement-scoped (student own / coordinator / HOD / advisor).
- **Response 200:** `{ id, placementId, companyScore?, academicScore?, defenseScore?, finalScore?,
  grade?, status, calculatedAt?, approvedByAdvisorId?, approvedByHodId?, advisorApprovedAt?,
  hodApprovedAt?, ... }`. **Errors:** 401, 403, 404, 422.

### POST /placements/:id/final-result

- **Auth:** COORDINATOR (or HOD). **Purpose:** calculate/generate the final result.
- **Behavior:** reads active `GradeConfiguration` (weights configurable — the 40/20/40 seed is a
  placeholder, never hard-coded); aggregates company/academic/defense scores; sets
  `finalScore`, `grade`, `status: CALCULATED`, `calculatedAt`. One per placement → duplicate `409`.
- **Response 201.** **Errors:** 400, 401, 403, 404, 409, 422.

### PATCH /final-results/:id

- **Auth:** HOD (approval), ADVISOR (academic review). **Purpose:** approval workflow.
- **Body (approval):** `{ status }`; sets `approvedByAdvisorId`/`advisorApprovedAt` or
  `approvedByHodId`/`hodApprovedAt` server-side per the `NEEDS UNIVERSITY CONFIRMATION`
  authority (see [workflows.md §8](/docs/api/workflows.md)).
- **Response 200.** **Errors:** 400, 401, 403, 404, 409, 422.

---

## GRADE CONFIGURATION

Weights are configurable; the 40/20/40 seed is a placeholder, not a permanent rule.

### GET /grade-configurations

- **Auth:** COORDINATOR, HOD (list). **Purpose:** list configurations.
- **Params:** `isActive`, `page`, `limit`. **Response 200:** paginated
  `{ id, name, companyWeight, academicWeight, defenseWeight, minimumPassScore, isActive,
  effectiveFrom, effectiveTo, ... }`. **Errors:** 401, 403, 422.

### GET /grade-configurations/:id

- **Auth:** COORDINATOR, HOD. **Errors:** 401, 403, 404, 422.

### POST /grade-configurations

- **Auth:** COORDINATOR, HOD. **Purpose:** add a configuration.
- **Body:** `{ name, companyWeight, academicWeight, defenseWeight, minimumPassScore, isActive?,
  effectiveFrom, effectiveTo? }`. Weights are validated to sum appropriately (service level);
  not hard-coded to 40/20/40. **Response 201.** **Errors:** 400, 401, 403, 422.

### PATCH /grade-configurations/:id

- **Auth:** COORDINATOR, HOD. **Purpose:** update a configuration. **Response 200.**
- **Errors:** 400, 401, 403, 404, 422.

---

## NOTIFICATIONS

In-app notification records only; email/SMS delivery is not implemented in this stage.

### GET /notifications

- **Auth:** AUTHENTICATED (own). **Purpose:** list own notifications.
- **Params:** `isRead`, `type`, `page`, `limit`. **Response 200:** paginated
  `{ id, userId, type, title, message, isRead, readAt?, createdAt }`. **Errors:** 401, 422.

### PATCH /notifications/:id/read

- **Auth:** AUTHENTICATED (own). **Purpose:** mark a notification as read.
- **Response 200.** **Errors:** 401, 403, 404, 422.

### PATCH /notifications/read-all

- **Auth:** AUTHENTICATED (own). **Purpose:** mark all own notifications read.
- **Response 200.** **Errors:** 401.

---

## AUDIT

Audit logs are primarily internal; not exposed to ordinary users.

### GET /audit-logs

- **Auth:** COORDINATOR, HOD. **Purpose:** list audit records.
- **Params:** `userId`, `action`, `entityType`, `entityId`, `from`, `to`, `page`, `limit`.
- **Response 200:** paginated `{ id, userId?, action, entityType, entityId?, oldValue?, newValue?,
  ipAddress?, userAgent?, createdAt }`. `AuditLog.entityId` is a flexible identifier (no
  universal FK). **Errors:** 401, 403, 422.

---

## DASHBOARDS

Summary data only; no chart UI. Each endpoint returns only the data appropriate to the role.

### GET /dashboard/student

- **Auth:** STUDENT (own). **Summary:** own current placement, counts of activities, weekly
  reports, attendance, pending documents, latest notifications, current status. **Errors:** 401, 403.

### GET /dashboard/company-supervisor

- **Auth:** COMPANY_SUPERVISOR (own). **Summary:** count of supervised students/placements by
  academic year, pending evaluations. **Errors:** 401, 403.

### GET /dashboard/academic-supervisor

- **Auth:** ACADEMIC_SUPERVISOR (own). **Summary:** assigned student counts, pending weekly
  reviews, upcoming visits, workload by academic year. **Errors:** 401, 403.

### GET /dashboard/coordinator

- **Auth:** COORDINATOR. **Summary:** total placements by status, active organizations,
  pending requests, pending evaluations/defenses, academic-year stats. **Errors:** 401, 403.

### GET /dashboard/hod

- **Auth:** HOD. **Summary:** department-level placement/status counts, pending supervisor
  assignment approvals, pending final-result approvals. **Errors:** 401, 403.

Each dashboard is calculated server-side from aggregated database queries.

---

## ANALYTICS

Analytics endpoints return aggregate summary data (not charts). Only useful analytics are
defined — avoid creating unnecessary endpoints.

Common filters: `academicYearId`, `semesterId?`, `departmentId`, `organizationId`, `status`.

### GET /analytics/placements

- **Auth:** COORDINATOR, HOD. **Purpose:** placement counts by status/academic-year/department. **Errors:** 401, 403, 422.

### GET /analytics/organizations

- **Auth:** COORDINATOR, HOD. **Purpose:** active organizations, placements per organization. **Errors:** 401, 403, 422.

### GET /analytics/supervisors

- **Auth:** COORDINATOR, HOD. **Purpose:** academic supervisor workload (computed from approved
  assignments) and company supervisor placement counts. Limits remain configurable. **Errors:** 401, 403, 422.

### GET /analytics/departments

- **Auth:** COORDINATOR, HOD. **Purpose:** placement participation per department. **Errors:** 401, 403, 422.

### GET /analytics/completion

- **Auth:** COORDINATOR, HOD. **Purpose:** completion/status distribution (ACTIVE/COMPLETED/etc.).
- **Errors:** 401, 403, 422.

### GET /analytics/grades

- **Auth:** COORDINATOR, HOD. **Purpose:** final grade distribution (uses `FinalResult`).
- **Errors:** 401, 403, 422.

---

## Endpoint Count Summary

| Group | Count |
| ----- | ----- |
| AUTH | 4 |
| USERS | 2 |
| DEPARTMENTS | 2 (+ mgmt note) |
| ACADEMIC YEARS | 2 (+ mgmt note) |
| SEMESTERS | 1 |
| ORGANIZATIONS | 4 |
| ORGANIZATION CONTACTS | 3 |
| COMPANY SUPERVISORS | 9 |
| OPPORTUNITIES | 4 |
| PLACEMENT REQUESTS | 4 |
| PLACEMENTS | 4 |
| PLACEMENT STATUS | 2 |
| SUPPORT LETTERS | 2 |
| PUBLIC VERIFICATION | 1 |
| SUPERVISOR ASSIGNMENTS | 4 |
| SUPERVISOR REASSIGNMENT | 1 |
| ACTIVITIES | 3 (+ sync) |
| WEEKLY REPORTS | 3 |
| ATTENDANCE | 3 |
| SUPERVISION VISITS | 3 |
| DOCUMENTS | 4 |
| FINAL REPORTS | 3 |
| COMPANY EVALUATIONS | 3 |
| ACADEMIC EVALUATIONS | 3 |
| DEFENSE | 6 |
| FINAL RESULTS | 3 |
| GRADE CONFIGURATION | 4 |
| NOTIFICATIONS | 3 |
| AUDIT | 1 |
| DASHBOARDS | 5 |
| ANALYTICS | 6 |
| **Total (approx)** | **~98** |
