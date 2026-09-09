# UIMMS Frontend Routes & Route Catalog

Stage 06 — Frontend Architecture & UI/UX Specification.

This document defines route organization (§57), layouts (§5), and the **complete route catalog**
(§72). Every route lists `PATH`, `ROLE`, `PURPOSE`, `MAIN COMPONENT`, `API DEPENDENCIES`,
`PERMISSIONS`, and `RESPONSIVE CONSIDERATIONS`.

Route protection is **client-side UX only**; backend authorization
([authorization.md](/docs/api/authorization.md)) remains authoritative (ADR-FE-02).

---

## 1. Route Organization

### 1.1 Categories

| Category | Routes | Guard |
| -------- | ------ | ----- |
| **Public routes** | `/login`, `/forgot-password`, `/reset-password` (future) | redirect to role home if already authenticated |
| **Public verification routes** | `/verify/support-letters/:code` | none (rate-limited API) |
| **Token routes** | `/evaluate/company/:token` | none — token is a credential-like single-use value |
| **Protected routes** | `/notifications`, `/profile`, `/unauthorized` | `AuthGuard` (authenticated) |
| **Role routes** | `/student/*`, `/company-supervisor/*`, `/academic-supervisor/*`, `/coordinator/*`, `/hod/*` | `RoleGuard(<role>)` |
| **Resource routes** | nested under role routes (`:id`, `:placementId`) | role guard + ownership/scope filter |
| **Root** | `/` | redirect by role (or `/login`) |
| **Not-found** | `*` | `NotFoundPage` |
| **Unauthorized** | `/unauthorized` | authenticated; also the landing page block for role mismatches |

### 1.2 Guard chain

A route resolves only when all three guard checks pass (§8 of the spec):

```
1. authenticated user            →  else → /login                            (AuthGuard)
2. role matches route base       →  else → /unauthorized                     (RoleGuard)
3. resource ownership/scope      →  else → 404 (hide existence) or /unauthorized
```

Scope (check 3) repeats the backend model cheaply for UX (e.g. a student page only shows the
student's own records; a company-supervisor page only loads `/company-supervisors/me/...`).
The frontend never trusts these checks for security.

### 1.3 Lazy loading

- Each role area is lazy-loaded as its own chunk: `student`, `company-supervisor`,
  `academic-supervisor`, `coordinator`, `hod`.
- Public pages, notifications, and profile are small chunks.
- Recharts is loaded only with coordinator/HOD analytics chunks (ADR-FE-11).
- Route-level code splits via `React.lazy` / `Suspense` in the router definition; a shared
  `PageSkeleton` avoids blank screens during load.

### 1.4 Router architecture (final decision, ADR-FE-02)

- `createBrowserRouter` (already used in Stage 01) with a single route tree.
- Guarded layout routes wrap role children.
- `AppProviders` supplies `AuthProvider` (session + refresh), `NotificationProvider`, and the
  route tree via `RouterProvider`.
- `Navigate` handles redirect-after-login (role home) and post-login deep links.

---

## 2. Route Catalog

Conventions: `AUTHENTICATED` = any active authenticated user. `CS` = Company Supervisor,
`AS` = Academic Supervisor, `C` = Coordinator, `H` = HOD. API paths are relative to `/api/v1`.
"Own" = restricted to the authenticated user's records (backend enforces).

### 2.1 Public routes

| PATH | ROLE | PURPOSE | MAIN COMPONENT | API DEPENDENCIES | PERMISSIONS | RESPONSIVE |
| ---- | ---- | ------- | -------------- | ---------------- | ----------- | ---------- |
| `/login` | PUBLIC | Authenticate (form, validation, error, loading, session-expiry return) | `LoginPage` | `POST /auth/login` | PUBLIC | Mobile-first centered card |
| `/forgot-password` | PUBLIC | Request password reset (future) | `ForgotPasswordPage` | (future contract) | PUBLIC | Centered card |
| `/reset-password` | PUBLIC | Complete password reset from link (future) | `ResetPasswordPage` | (future contract) | PUBLIC | Centered card |
| `/verify/support-letters/:code` | PUBLIC | Public support-letter verification (no account needed) | `PublicLetterVerificationPage` | `GET /public/support-letters/:verificationCode` | PUBLIC + rate-limit | Minimal layout; result card fits small screens |
| `/evaluate/company/:token` | PUBLIC (token) | Passwordless company evaluation (single-use, expiry-aware) | `CompanyEvaluationTokenPage` | token-bound `GET/POST /placements/:id/company-evaluation` (ADR-API-06) | token-only | Minimal layout; form is mobile-first |

### 2.2 Root / common

| PATH | ROLE | PURPOSE | MAIN COMPONENT | API DEPENDENCIES | PERMISSIONS | RESPONSIVE |
| ---- | ---- | ------- | -------------- | ---------------- | ----------- | ---------- |
| `/` | — | Redirect to role home or `/login` | `RootRedirect` | — | — | — |
| `/unauthorized` | AUTHENTICATED | Role-mismatch / insufficient-privilege state | `UnauthorizedPage` | — | AUTHENTICATED | Card + return-home action |
| `*` | — | Not found | `NotFoundPage` | — | — | Server renders SPA fallback; page responsive |

### 2.3 Student routes (`/student/*`)

| PATH | ROLE | PURPOSE | MAIN COMPONENT | API DEPENDENCIES | PERMISSIONS | RESPONSIVE |
| ---- | ---- | ------- | -------------- | ---------------- | ----------- | ---------- |
| `/student/dashboard` | STUDENT | Summary cards: placement status, org, dates, supervisors, progress, weekly report status, documents, evaluations, final report, notifications | `StudentDashboardPage` | `GET /dashboard/student`, `GET /placements` (own), `GET /notifications` | own records | Cards stack to 1-col mobile |
| `/student/organizations` | STUDENT | Organization discovery: search, filters, pagination, details, opportunities | `OrganizationDirectoryPage` | `GET /organizations`, `GET /opportunities` | view only | Filters collapse on mobile |
| `/student/organizations/:id` | STUDENT | Organization details + available opportunities | `OrganizationDetailPage` | `GET /organizations/:id`, `GET /opportunities` (filtered) | view only | Detail cards stack |
| `/student/placement-requests` | STUDENT | Own requests incl. full history (rejected + approved preserved) | `PlacementRequestListPage` | `GET /placement-requests` (own) | own records | Table→cards on mobile |
| `/student/placement-requests/new` | STUDENT | New request: opportunity-based **or** student-found organization | `PlacementRequestFormPage` | `GET /academic-years`, `GET /departments`, `GET /organizations`, `GET /opportunities`, `POST /placement-requests` | own create | Long form, mobile-friendly sections |
| `/student/placement-requests/:id` | STUDENT | Request detail: status, submitted date, organization, rejection reason, next action | `PlacementRequestDetailPage` | `GET /placement-requests/:id`, `PATCH /placement-requests/:id` (DRAFT/SUBMITTED edit + cancel) | own records | Card + inline status |
| `/student/my-placement` | STUDENT | Current placement overview + timeline (real status/history data) | `MyPlacementPage` | `GET /placements/:id`, `GET /placements/:id/status-history` | own placement | Timeline vertical on mobile |
| `/student/support-letter` | STUDENT | Letter status, letter number, issue info, QR verification info, regeneration state | `SupportLetterPage` | `GET /placements` (own, to find current placement) + `GET /placements/:id/support-letter` | own (letter not generated = empty state) | Card layout |
| `/student/logbook` | STUDENT | Daily activities: list, create, edit allowed, weekly progress, offline sync status | `LogbookPage` | `GET /placements/:id/activities`, `POST /placements/:id/activities`, `PATCH /activities/:id`, `POST /activities/sync` | own create/edit | Mobile-first editing + sync banner |
| `/student/weekly-reports` | STUDENT | Weekly reports list + submission status | `WeeklyReportListPage` | `GET /placements/:id/weekly-reports` | own | Table→cards |
| `/student/weekly-reports/:id` | STUDENT | Report detail, edit draft, submit, duplicate handling | `WeeklyReportDetailPage` | `GET /placements/:id/weekly-reports`, `PATCH /weekly-reports/:id` | own | Long form sections |
| `/student/attendance` | STUDENT | Attendance records + summary | `AttendancePage` | `GET /placements/:id/attendance` | own (view) | Calendar/list responsive |
| `/student/documents` | STUDENT | Document uploads, status, download where authorized, rejection reason | `DocumentListPage` | `GET /placements/:id/documents`, `POST /placements/:id/documents`, `GET /documents/:id` | own create/view + download | Card list on mobile |
| `/student/final-report` | STUDENT | Final report draft/submission, review status, rejection feedback, approval | `FinalReportPage` | `GET /placements/:id/final-report`, `POST /placements/:id/final-report`, `PATCH /final-reports/:id` | own draft/submit | Long form + unsaved-changes guard |
| `/student/evaluation-status` | STUDENT | Evaluation status: company, academic, final result | `EvaluationStatusPage` | `GET /placements/:id/company-evaluation`, `GET /placements/:id/academic-evaluation`, `GET /placements/:id/final-result` | own (read) | Card summary |

### 2.4 Company Supervisor routes (`/company-supervisor/*`)

| PATH | ROLE | PURPOSE | MAIN COMPONENT | API DEPENDENCIES | PERMISSIONS | RESPONSIVE |
| ---- | ---- | ------- | -------------- | ---------------- | ----------- | ---------- |
| `/company-supervisor/dashboard` | CS | ONE supervisor → MANY students across departments/years: current interns, status, pending reviews, evaluation status | `CompanySupervisorDashboardPage` | `GET /dashboard/company-supervisor`, `GET /company-supervisors/me`, `GET /company-supervisors/me/placements` | own org placements | Cards + counts; scrollable |
| `/company-supervisor/students` | CS | Supervised students list with search/department/year/status filters + pagination | `SupervisedStudentListPage` | `GET /company-supervisors/me/students`, `GET /company-supervisors/me/placements` | own placements only | Filter drawer on mobile |
| `/company-supervisor/students/:id` | CS | Student detail limited to supervision info: overview, placement, attendance, weekly progress, activities, evaluation, status | `SupervisedStudentDetailPage` | `GET /placements/:id`, `GET /placements/:id/attendance`, `GET /placements/:id/weekly-reports`, `GET /placements/:id/activities`, `GET /placements/:id/company-evaluation` | own placement only; **no admin data** | Collapsible sections |
| `/company-supervisor/students/:id/weekly-reviews` | CS | Review weekly reports + activities, feedback (where API permits) | `StudentWeeklyReviewPage` | `GET /placements/:id/weekly-reports`, `GET /placements/:id/activities`, `PATCH /weekly-reports/:id` (where permitted) | own placement | Detail + action bar |
| `/company-supervisor/evaluations/:placementId` | CS | Company evaluation form: correct student/placement/template, criteria, valid scores, totals, submit, no duplicate submit | `CompanyEvaluationFormPage` | `GET/POST /placements/:placementId/company-evaluation`, `PATCH /company-evaluations/:id` | own placement | Mobile-first scoring; sticky total |
| `/company-supervisor/acceptances/:placementId` | CS | Accept a placement (records acceptance/start date, supporting doc) | `CompanyAcceptancePage` | `POST /placements/:placementId/status` (`COMPANY_ACCEPTED`, [workflows](/docs/api/workflows.md) §2/§4), document upload via `POST /placements/:placementId/documents` | own placement | Single-action card |

### 2.5 Academic Supervisor routes (`/academic-supervisor/*`)

| PATH | ROLE | PURPOSE | MAIN COMPONENT | API DEPENDENCIES | PERMISSIONS | RESPONSIVE |
| ---- | ---- | ------- | -------------- | ---------------- | ----------- | ---------- |
| `/academic-supervisor/dashboard` | AS | Assigned students, active placements, deadlines, missing reports, recent activity, visits, evaluation status | `AcademicSupervisorDashboardPage` | `GET /dashboard/academic-supervisor`, `GET /supervisor-assignments` (own, APPROVED) | assigned only | Cards + counts |
| `/academic-supervisor/students` | AS | Assigned students: search, status, academic year, department, pagination | `AssignedStudentListPage` | `GET /supervisor-assignments` (own), `GET /placements` (assignment-scoped) | assigned only | Filter drawer on mobile |
| `/academic-supervisor/students/:id` | AS | Full progress detail: placement, logbook, weekly reports, attendance, documents, visits, final report, academic evaluation | `AssignedStudentDetailPage` | `GET /placements/:id`, `GET /placements/:id/activities`, `GET /placements/:id/weekly-reports`, `GET /placements/:id/attendance`, `GET /placements/:id/documents`, `GET /placements/:id/visits`, `GET /placements/:id/final-report`, `GET /placements/:id/academic-evaluation` | assigned only | Collapsible sections; reviews on mobile |
| `/academic-supervisor/visits` | AS | Visits list for assigned students + next visit | `VisitListPage` | `GET /placements/:id/visits` (per student) | assigned | List/cards |
| `/academic-supervisor/visits/new` | AS | Create a supervision visit (date, type, observations, follow-up, location) | `VisitFormPage` | `POST /placements/:id/visits` (per placement) | assigned | Mobile form |
| `/academic-supervisor/evaluations/:placementId` | AS | Academic evaluation: criteria, scores, comments, total, submission/review status | `AcademicEvaluationFormPage` | `GET/POST /placements/:placementId/academic-evaluation`, `PATCH /academic-evaluations/:id` | assigned only | Mobile-first scoring |

### 2.6 Coordinator routes (`/coordinator/*`)

| PATH | ROLE | PURPOSE | MAIN COMPONENT | API DEPENDENCIES | PERMISSIONS | RESPONSIVE |
| ---- | ---- | ------- | -------------- | ---------------- | ----------- | ---------- |
| `/coordinator/dashboard` | C | Operational visibility: eligible/placed/unplaced, pending requests, active/completed, inactive, missing docs, pending evaluations, workload, org stats (charts where useful) | `CoordinatorDashboardPage` | `GET /dashboard/coordinator`, `GET /analytics/placements`, `GET /analytics/organizations`, `GET /analytics/supervisors`, `GET /analytics/departments`, `GET /analytics/completion` | coordinator scope | Cards + charts; charts below cards on mobile |
| `/coordinator/organizations` | C | Org list, search, filters, create, edit, activate/deactivate | `OrganizationListPage` | `GET /organizations`, `POST /organizations`, `PATCH /organizations/:id` | manage | Table→cards; filter drawer |
| `/coordinator/organizations/new` | C | Create a persistent organization | `OrganizationFormPage` | `POST /organizations` | manage | Mobile form |
| `/coordinator/organizations/:id` | C | Org detail: contacts, supervisors, opportunities, placement history | `OrganizationDetailPage` | `GET /organizations/:id`, `GET /organizations/:id/contacts`, `POST/PATCH /organizations/:id/contacts/:contactId`, `GET /company-supervisors`, `GET /opportunities`, `GET /placements` (org filter) | manage | Tabbed sections; tabs→accordion on mobile |
| `/coordinator/company-supervisors` | C | Company supervisor accounts: list, create, edit, activate/deactivate | `CompanySupervisorListPage` | `GET /company-supervisors`, `POST /company-supervisors`, `PATCH /company-supervisors/:id`, `PATCH /company-supervisors/:id/status` | manage | Table→cards; confirm deactivation |
| `/coordinator/company-supervisors/new` | C | Register a company supervisor account | `CompanySupervisorFormPage` | `POST /company-supervisors` | manage | Mobile form |
| `/coordinator/opportunities` | C | Opportunity list, create, edit | `OpportunityListPage` | `GET /opportunities`, `POST /opportunities`, `PATCH /opportunities/:id` | manage | Table→cards |
| `/coordinator/placements` | C | Placements with filters (student, org, department, year, status, dates) | `PlacementListPage` | `GET /placements` (coordinator filters) | view/manage | Filter drawer + table→cards |
| `/coordinator/placements/new` | C | Create a placement directly (or convert approved request) | `PlacementFormPage` | `GET /departments`, `GET /academic-years`, `GET /semesters`, `GET /organizations`, `POST /placements` | manage | Long mobile form |
| `/coordinator/placements/:id` | C | Placement detail + lifecycle actions (status transitions via matrix), timeline | `PlacementDetailPage` | `GET /placements/:id`, `GET /placements/:id/status-history`, `POST /placements/:id/status`, `PATCH /placements/:id` | manage (transitions) | Timeline vertical mobile |
| `/coordinator/placements/:id/support-letter` | C | Generate/regulate support letter (one per placement; 409 on duplicate) | `SupportLetterManagePage` | `POST /placements/:id/support-letter`, `GET /placements/:id/support-letter` | generate | Card + confirmation |
| `/coordinator/placement-requests` | C | Request queue incl. pending; history preserved | `PlacementRequestQueuePage` | `GET /placement-requests` (all), `PATCH /placement-requests/:id` | review/approve/reject | Filter by status; cards on mobile |
| `/coordinator/placement-requests/:id` | C | Review, approve, reject with reason; conversion to placement | `PlacementRequestReviewPage` | `GET /placement-requests/:id`, `PATCH /placement-requests/:id`, `POST /placements` (from approved request) | review | Detail + reason form |
| `/coordinator/supervisor-assignments` | C | Propose assignments, view workload, propose reassignment | `SupervisorAssignmentListPage` | `GET /supervisor-assignments`, `GET /analytics/supervisors`, `POST /supervisor-assignments` | propose | Table→cards |
| `/coordinator/supervisor-assignments/new` | C | Propose an academic supervisor for a placement | `SupervisorAssignmentFormPage` | `POST /supervisor-assignments`, `GET /supervisor-assignments` (workload view) | propose | Mobile form |
| `/coordinator/reassignments/:placementId` | C | Supervisor reassignment (old → historical, new → current, HOD approval pending) | `SupervisorReassignmentPage` | `POST /placements/:placementId/supervisor-reassignment` | propose | Confirmation dialog |
| `/coordinator/monitoring` | C | Monitoring: active placements, inactive students, missing reports/documents, upcoming completions, pending evaluations, workloads, org distribution | `MonitoringPage` | `GET /placements` (filters), `GET /analytics/completion`, `GET /analytics/organizations`, `GET /analytics/supervisors` | view | List groups; charts compact on mobile |
| `/coordinator/defense` | C | Defense sessions list (schedule/edit status) | `DefenseSessionListPage` | `GET /defense-sessions`, `POST /defense-sessions`, `PATCH /defense-sessions/:id` | manage | Table→cards |
| `/coordinator/defense/new` | C | Schedule a defense session | `DefenseSessionFormPage` | `POST /defense-sessions` | manage | Mobile form |
| `/coordinator/defense/:id` | C | Session detail, panel members, student schedule, scores, results | `DefenseSessionDetailPage` | `GET /defense-sessions/:id`, `GET/POST /defense-sessions/:id/panel`, `GET/POST /defense-sessions/:id/scores` | manage + scores | Panels; scores table scrolls horizontally |
| `/coordinator/final-results` | C | Final results list + calculate | `FinalResultListPage` | `GET /placements/:id/final-result`, `POST /placements/:id/final-result` | calculate | Table→cards |
| `/coordinator/grade-configurations` | C | Grade configuration: list, create, update (weights configurable — never hard-coded) | `GradeConfigurationPage` | `GET /grade-configurations`, `POST /grade-configurations`, `PATCH /grade-configurations/:id` | manage | Mobile form |
| `/coordinator/audit-logs` | C | Audit log viewer | `AuditLogPage` | `GET /audit-logs` | view | Table + filters |

### 2.7 HOD routes (`/hod/*`)

| PATH | ROLE | PURPOSE | MAIN COMPONENT | API DEPENDENCIES | PERMISSIONS | RESPONSIVE |
| ---- | ---- | ------- | -------------- | ---------------- | ----------- | ---------- |
| `/hod/dashboard` | H | Department-level: internship students, placement rate, active/unplaced, workloads, pending approvals, completion, department performance | `HodDashboardPage` | `GET /dashboard/hod`, `GET /analytics/departments`, `GET /analytics/completion`, `GET /analytics/grades` | HOD scope | Cards + charts below on mobile |
| `/hod/supervisor-assignments` | H | Proposed assignments: details, workload, approve/reject with reason; history preserved | `HodAssignmentApprovalPage` | `GET /supervisor-assignments` (`PROPOSED`), `GET /analytics/supervisors`, `PATCH /supervisor-assignments/:id` | approve/reject | Approve/reject action bar |
| `/hod/final-results` | H | Pending results: placement/student info, component + final score, grade, approval/rejection where API permits; authority `NEEDS UNIVERSITY CONFIRMATION`, no invented levels | `HodFinalResultPage` | `GET /placements/:id/final-result`, `PATCH /final-results/:id` (approval) | approve | Detail + confirm dialog |

### 2.8 Shared authenticated routes

| PATH | ROLE | PURPOSE | MAIN COMPONENT | API DEPENDENCIES | PERMISSIONS | RESPONSIVE |
| ---- | ---- | ------- | -------------- | ---------------- | ----------- | ---------- |
| `/notifications` | AUTHENTICATED | Notification center: unread count, list, mark read, mark all read, type, timestamp, navigate to record | `NotificationCenterPage` | `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all` | own | List; badges on mobile |
| `/profile` | AUTHENTICATED | View/update allowed profile info; never exposes password hash, JWT, refresh token, security data | `ProfilePage` | `GET /users/me`, `PATCH /users/me` | own | Mobile form |

---

## 3. Cross-Role Route Coverage Notes

- **No `/students` catalog route exists** for the coordinator. The Stage 05 catalog exposes
  students through placements/placement-requests only; coordinator screens derive student
  data from `GET /placements`, `GET /placement-requests`, `GET /analytics/*`. No invented
  `/students` endpoint is referenced (ADR-FE-10).
- **Company supervisor student detail** (`/company-supervisor/students/:id`) shows only
  supervision-relevant information (§24); it must not request admin-only data.
- **Public verification** and **token evaluation** pages use minimal layouts so a public
  verifier or a company link user never sees the full application.
- **Defense** is reachable by coordinator/HOD (management and scores); students and academic
  supervisors see defense information only within their scoped detail screens (per the
  allowed endpoints — no dedicated `/student/defense` route is invented).

## 4. Route Catalog Cross-Check

- Every `API DEPENDENCIES` value above maps to an entry in [endpoints.md](/docs/api/endpoints.md).
- Status transitions referenced (e.g. `COMPANY_ACCEPTED`, final-result calculation/approval)
  follow [workflows.md](/docs/api/workflows.md).
- Full API-dependency map per feature module is in [api-integration.md](/docs/frontend/api-integration.md).