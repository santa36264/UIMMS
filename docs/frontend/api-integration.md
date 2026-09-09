# UIMMS Frontend API Integration

Stage 06 — Frontend Architecture & UI/UX Specification.

This document defines the Axios service layer (§56), how frontend types correspond to the API
contract (§70), and the API consistency check (§77).

---

## 1. Service Layer Design

All HTTP calls go through a centralized Axios service layer — **no raw Axios calls scattered
through components** (ADR-FE-04). The Stage 01 `client/src/services/api.js` is the foundation
and grows into `services/apiClient.js` plus domain modules:

```
services/
  apiClient.js              Base URL, interceptors, error normalization, token refresh
  authApi.js                POST /auth/login|refresh|logout, GET /auth/me
  userApi.js                GET/PATCH /users/me
  organizationApi.js        /organizations (+ contacts)
  companySupervisorApi.js   /company-supervisors (+ /me, /me/students, /me/placements)
  opportunityApi.js         /opportunities
  placementRequestApi.js    /placement-requests
  placementApi.js           /placements (+ status, status-history, support-letter, reassignment)
  supervisorAssignmentApi.js /supervisor-assignments
  activityApi.js            /activities (+ /sync)
  weeklyReportApi.js        /weekly-reports
  attendanceApi.js          /attendance
  visitApi.js               /visits
  documentApi.js            /documents
  evaluationApi.js          company/academic evaluations
  defenseApi.js             /defense-sessions (+ panel, scores)
  finalResultApi.js         /final-results
  gradeConfigApi.js         /grade-configurations
  notificationApi.js        /notifications (+ read, read-all)
  auditApi.js               /audit-logs
  dashboardApi.js           /dashboard/*
  analyticsApi.js           /analytics/*
  publicApi.js              /public/support-letters/:code
```

### 1.1 Base URL and headers

- `baseURL` from env (`VITE_API_BASE_URL`), defaulting to `/api/v1` in production (reverse
  proxy) and the dev origin (`http://localhost:5000/api/v1`) in development — kept in `.env`,
  never secrets.
- After login, the interceptors attach `Authorization: Bearer <accessToken>` automatically.
- No tokens stored in source code; access token held by the auth layer
  ([state-management.md](/docs/frontend/state-management.md) §2).

### 1.2 Interceptors

- **Request:** attach authorization header when a token exists.
- **Response:**
  1. Success → resolve `data` (the API envelope `{ success, message, data, meta }` is unwrapped
     by typed helpers; components receive typed payloads).
  2. `401` → attempt **one** silent refresh (`POST /auth/refresh`), retry the original request;
     if refresh fails → `authStore.setSessionExpired()` → session-expired dialog → `/login`.
  3. Other errors → normalized `ApiError { code, message, status, errors? }` matching
     [errors.md](/docs/api/errors.md).

### 1.3 Error normalization

Every error becomes a typed `ApiError` (never raw Axios payloads in components):

```
network (ECONNABORTED / no response)  →  ApiError('NETWORK_ERROR', ...)
401                                   →  session refresh path (then UNAUTHORIZED)
403                                   →  FORBIDDEN
404                                   →  NOT_FOUND
409                                   →  CONFLICT
413 / 415                              →  FILE_TOO_LARGE / UNSUPPORTED_MEDIA_TYPE
422                                   →  VALIDATION_ERROR { errors: [...] }
429                                   →  RATE_LIMITED
status >= 500                         →  SERVER_ERROR
```

The UI maps these to the friendly states in [components.md](/docs/frontend/components.md) §4.

### 1.4 Token handling strategy

- Access + refresh tokens from `POST /auth/login` (contract in
  [authentication.md](/docs/api/authentication.md)).
- Access token attached per request; access expiry → silent refresh with a single-flight guard
  (concurrent 401s share one refresh call), then retry.
- Logout clears local tokens; if the later refresh store/revocation exists, logout calls
  `POST /auth/logout`.
- Auth persistence storage decision is deliberately left to the auth implementation stage
  (ADR-API-03); the service layer keeps this behind `authStore` so swapping storage is isolated.

## 2. Types and API Contract (§70)

Frontend types mirror API responses **exactly**. Rules (ADR-FE-10):

1. Types are defined from `docs/api/endpoints.md` + `server/prisma/schema.prisma` — the
   frontend must **not invent fields**.
2. Enums in the UI (status badges, filters) use the schema enum values verbatim.
3. Only the documented response subset is typed (e.g. public verification returns the safe
   subset; `Document` metadata has no `filePath` exposure at the UI layer).
4. When the API contract changes, the flow is: **API contract → frontend types → UI**.
   Missing/unknown fields are never silently guessed.
5. Where the contract marks a value `CONFIGURABLE` or `NEEDS UNIVERSITY CONFIRMATION`, the type
   is a plain value and the UI reads it from configuration/API — never a hard-coded constant
   (e.g. grade weights).

Type modules live per-feature (`features/*/types.js`); cross-cutting types (User, Role, enum
literals, pagination `meta`) live in `types/`.

## 3. API Dependency Map (consistency check vs `endpoints.md`)

Every route in [routes.md](/docs/frontend/routes.md) references only endpoints that exist in
`docs/api/endpoints.md`. Summary of feature → API binding:

| Feature module | API dependencies (all verified against the catalog) |
| -------------- | ---------------------------------------------------- |
| auth | `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` |
| profile | `GET /users/me`, `PATCH /users/me` |
| organizations | `GET/POST /organizations`, `GET/PATCH /organizations/:id`, `GET/POST /organizations/:id/contacts`, `PATCH /organizations/:id/contacts/:contactId` |
| company-supervisors | `GET/POST /company-supervisors`, `PATCH /company-supervisors/:id`, `PATCH /company-supervisors/:id/status`, `GET /company-supervisors/me`, `GET /company-supervisors/me/students`, `GET /company-supervisors/me/placements` |
| opportunities | `GET/POST /opportunities`, `GET/PATCH /opportunities/:id` |
| placement-requests | `GET/POST /placement-requests`, `GET/PATCH /placement-requests/:id` |
| placements | `GET/POST /placements`, `GET/PATCH /placements/:id`, `POST /placements/:id/status`, `GET /placements/:id/status-history` |
| support-letters | `POST /placements/:id/support-letter`, `GET /placements/:id/support-letter`; public: `GET /public/support-letters/:verificationCode` |
| supervisor-assignments | `GET/POST /supervisor-assignments`, `PATCH /supervisor-assignments/:id`, `POST /placements/:id/supervisor-reassignment` |
| logbook | `GET/POST /placements/:id/activities`, `PATCH /activities/:id`, `POST /activities/sync` |
| weekly-reports | `GET/POST /placements/:id/weekly-reports`, `PATCH /weekly-reports/:id` |
| attendance | `GET/POST /placements/:id/attendance`, `PATCH /attendance/:id` |
| supervision-visits | `GET/POST /placements/:id/visits`, `PATCH /visits/:id` |
| documents | `GET/POST /placements/:id/documents`, `GET /documents/:id`, `PATCH /documents/:id` |
| final-reports | `GET/POST /placements/:id/final-report`, `PATCH /final-reports/:id` |
| evaluations | `GET/POST /placements/:id/company-evaluation`, `GET/POST /placements/:id/academic-evaluation`, `PATCH /company-evaluations/:id`, `PATCH /academic-evaluations/:id` |
| defense | `GET/POST /defense-sessions`, `GET/PATCH /defense-sessions/:id`, `GET/POST /defense-sessions/:id/panel`, `GET/POST /defense-sessions/:id/scores` |
| grades | `GET/POST /placements/:id/final-result`, `PATCH /final-results/:id`, `GET/POST /grade-configurations`, `PATCH /grade-configurations/:id` |
| notifications | `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all` |
| audit | `GET /audit-logs` |
| dashboards | `GET /dashboard/student|company-supervisor|academic-supervisor|coordinator|hod` |
| analytics | `GET /analytics/placements|organizations|supervisors|departments|completion`, `GET /analytics/grades` |
| catalogs | `GET /departments`, `GET /academic-years`, `GET /semesters` |

**Consistency decisions:**

- No `/students` catalog endpoint is invented (coordinator derives student info from
  placements/placement-requests/analytics).
- The passwordless company evaluation is served through the existing company-evaluation
  endpoints via the secure token access mode (ADR-API-06) — no separate endpoint invented.
- The magic-link `/evaluate/company/:token` is a **frontend route** for that token mode; the
  token resolution is backend behavior.

## 4. Database Consistency (§78)

Every frontend entity corresponds to a schema model (checked against `schema.prisma`):
`User`, `Role`, `StudentProfile`, `Organization`, `OrganizationContact`,
`CompanySupervisorProfile`, `AcademicSupervisorProfile`, `InternshipOpportunity`, `Placement`,
`PlacementStatusHistory`, `PlacementRequest`, `SupervisorAssignment`, `SupervisionVisit`,
`DailyActivity`, `WeeklyReport`, `AttendanceRecord`, `Document`, `SupportLetter`,
`EvaluationTemplate`, `EvaluationCriterion`, `Evaluations`, `EvaluationScore`, `FinalReport`,
`DefenseSession`, `DefensePanelMember`, `DefenseScore`, `FinalResult`, `GradeConfiguration`,
`Notification`, `AuditLog`, `Department`, `AcademicYear`, `Semester`.
No frontend-only entities are introduced.

## 5. Business-Rule Consistency (§79)

Placement, request, assignment, evaluation, final-report, defense, and final-result states in
the UI are exactly the schema enums and the transition matrices in
[workflows.md](/docs/api/workflows.md). The timeline, status badges, filters, and move/action
buttons do not introduce conflicting states. `NEEDS UNIVERSITY CONFIRMATION` authorities
(e.g. final-result approval) are shown from the API fields already present — no invented
approval levels.