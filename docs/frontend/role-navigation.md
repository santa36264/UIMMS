# UIMMS Role-Based Navigation & Matrix

Stage 06 — Frontend Architecture & UI/UX Specification.

This document defines role-based application areas (§6), role routing (§8), and the complete
**role-navigation matrix** (§71). The matrix follows the authorization documentation
([authorization.md](/docs/api/authorization.md)) exactly — permission is reflected in the UI
only as the backend allows it.

---

## 1. One Application, Role-Aware Navigation

Five operating roles in **one** React application with role-aware routing/navigation
(ADR-FE-02). The authenticated layout renders a role-specific sidebar and top navigation.
`/notifications` and `/profile` are shared. The root `/` redirects per role:

| Role | Home |
| ---- | ---- |
| STUDENT | `/student/dashboard` |
| COMPANY_SUPERVISOR | `/company-supervisor/dashboard` |
| ACADEMIC_SUPERVISOR | `/academic-supervisor/dashboard` |
| COORDINATOR | `/coordinator/dashboard` |
| HOD | `/hod/dashboard` |

A user with multiple roles picks their active role; if no active role resolves, the app
defaults to `/unauthorized` guidance.

## 2. Student Navigation (§9)

Sidebar sections (all map to real API-backed pages; see catalog):

- Dashboard
- My Placement (placement overview + timeline)
- Find Organization (directory + opportunities)
- Placement Requests (list + new, history preserved)
- Support Letter
- Logbook
- Weekly Reports
- Attendance
- Documents
- Final Report
- Evaluation Status
- Notifications (shared)
- Profile (shared)

Only features supported by the API are included. Placement requests keep **full history**
(Company A rejected → Company B approved); previous requests are never overwritten (§13).

## 3. Company Supervisor Navigation (§22–§27)

Designed around the real model: **one supervisor → many UIMMS students → possibly multiple
departments → possibly multiple academic years**. No per-student accounts/dashboards.

- Dashboard (current interns, placement status, department, academic year, start/end dates,
  pending reviews, evaluation status, inactive/completed where authorized)
- Students (search + department/year/status filters + pagination; only authorized UIMMS
  students ever appear — other universities' students never display)
- Student detail (overview, placement, attendance, weekly progress, activities, evaluation,
  status — supervision information only; no unnecessary administrative data)
- Weekly reviews (view reports/activities, feedback, approve/reject where API permits,
  clear action confirmation)
- Company evaluation (`/company-supervisor/evaluations/:placementId`)
- Company acceptance (`/company-supervisor/acceptances/:placementId`)

## 4. Academic Supervisor Navigation (§28–§32)

- Dashboard (assigned students, active placements, upcoming deadlines, missing reports,
  recent activity, visits, evaluation status)
- Students (search, status, academic year, department where applicable, pagination; only
  assigned/authorized)
- Student detail (placement, progress, logbook, weekly reports, attendance, documents,
  supervision visits, final report, academic evaluation)
- Visits (list + new; date, type, observations, follow-up, location — **no GPS/geofencing**)
- Academic evaluation (`/academic-supervisor/evaluations/:placementId`)

## 5. Coordinator Navigation (§33–§39)

- Dashboard (operational visibility + charts)
- Organizations (list/create/edit/activate-deactivate + contacts + supervisors +
  opportunities + placement history; organizations remain persistent across years)
- Company Supervisors (accounts + status)
- Opportunities
- Placements (+ lifecycle/status + timeline + support letter)
- Placement Requests (queue, review, approve/reject with reason, history)
- Supervisor Assignments (propose, workload, reassignment — no hard-coded 3/4 limit)
- Monitoring (active placements, inactive students, missing weekly reports, missing documents,
  upcoming completion dates, pending evaluations, supervisor workload, org distribution)
- Defense (sessions, panel, scores)
- Final Results (+ calculate)
- Grade Configurations
- Audit Logs

Reassignment UX (§38): the **old** assignment moves to "Historical", the **new** assignment
becomes "Current (pending HOD approval)". Historical assignments are never deleted — the UI
labels and links them accordingly.

## 6. HOD Navigation (§40–§42)

- Dashboard (department-level management, charts)
- Supervisor Assignments (approve/reject proposals with reason; history preserved)
- Final Results (pending results, component + final scores, grade, approval)
- Department analytics (placement statistics, completion, grades)

Final-result approval authority stays exactly as the API permits — `NEEDS UNIVERSITY
CONFIRMATION`; **no invented approval levels** (§42).

## 7. Shared Navigation

- Notifications: center + unread badge in top nav (all roles).
- Profile: view/update allowed info (all roles); never exposes password hash, JWT, refresh
  token, or internal security data (ADR-FE-10).
- Defense: management lives under coordinator; scoped defense info appears only where the API
  allows (no invented student/AS defense route).

## 8. Role-Navigation Matrix (§71)

Legend: `VIEW` (view only), `CREATE` (create), `UPDATE` (existing resource), `APPROVE`,
`REJECT`, `NONE`. Scope qualifiers: `OWN` (own records only), `SCOPED` (org/assignment-scoped),
`LIMITED` (certain transitions only). The matrix reflects
[authorization.md](/docs/api/authorization.md) §5 and the workflow actors in
[workflows.md](/docs/api/workflows.md).

| Feature | Student | Company Supervisor | Academic Supervisor | Coordinator | HOD |
| ------- | ------- | ------------------ | ------------------- | ----------- | --- |
| Role dashboard | VIEW(OWN) | VIEW(OWN) | VIEW(OWN) | VIEW | VIEW |
| Organization directory (view/search) | VIEW | VIEW (own org context) | VIEW | VIEW | VIEW |
| Organization management (create/edit/deactivate) | NONE | NONE | NONE | CREATE, UPDATE | UPDATE (management) |
| Organization contacts (view) | VIEW (scoped) | VIEW (own org) | VIEW | VIEW | VIEW |
| Organization contacts (manage) | NONE | NONE | NONE | CREATE, UPDATE | UPDATE |
| Opportunities (view) | VIEW | VIEW | VIEW | VIEW | VIEW |
| Opportunities (create/update) | NONE | UPDATE (own org, where appropriate) | NONE | CREATE, UPDATE | CREATE, UPDATE |
| Placement request (submit) | CREATE(OWN) | NONE | NONE | NONE | NONE |
| Placement request (edit own DRAFT/SUBMITTED) | UPDATE(OWN) | NONE | NONE | NONE | NONE |
| Placement request (review/approve/reject) | NONE | NONE | NONE | APPROVE, REJECT | APPROVE, REJECT |
| Placement request (cancel/withdraw) | UPDATE(OWN) | NONE | NONE | UPDATE | UPDATE |
| Placement request (view history) | VIEW(OWN) | NONE | NONE | VIEW | VIEW |
| Placement management (create/update fields) | NONE | NONE | NONE | CREATE, UPDATE | CREATE, UPDATE |
| Placement view | VIEW(OWN) | VIEW(SCOPED) | VIEW(assigned) | VIEW | VIEW |
| Placement status transitions | UPDATE(LIMITED: WITHDRAWN/CANCELLED own) | UPDATE(LIMITED: COMPANY_ACCEPTED) | NONE | UPDATE (transition matrix) | UPDATE (via letter sub-flow) |
| Placement status history (view) | VIEW(OWN) | VIEW(SCOPED) | VIEW(assigned) | VIEW | VIEW |
| Support letter (view) | VIEW(OWN) | NONE | NONE | VIEW | VIEW |
| Support letter (generate) | NONE | NONE | NONE | CREATE | CREATE |
| Support letter (public verification) | (public/role-neutral, separate PUBLIC feature) | | | | |
| Company acceptance | NONE | UPDATE(LIMITED: own placement) | NONE | UPDATE | NONE |
| Supervisor assignment (view) | VIEW(OWN) | NONE | VIEW(OWN) | VIEW | VIEW |
| Supervisor assignment (propose) | NONE | NONE | NONE | CREATE | NONE |
| Supervisor assignment (approve/reject) | NONE | NONE | NONE | NONE | APPROVE, REJECT |
| Supervisor reassignment | NONE | NONE | NONE | CREATE | NONE |
| Logbook/activities (create/edit) | CREATE, UPDATE(OWN) | VIEW(SCOPED) | VIEW(assigned) | VIEW | VIEW |
| Logbook activities (review) | NONE | NONE | APPROVE, REJECT (assigned) | VIEW | VIEW |
| Weekly reports (create/edit/submit) | CREATE, UPDATE(OWN) | VIEW(SCOPED) | VIEW(assigned) | VIEW | VIEW |
| Weekly reports (review) | NONE | UPDATE (feedback where API permits) | APPROVE, REJECT (assigned, where API permits) | VIEW | VIEW |
| Attendance (view) | VIEW(OWN) | VIEW(SCOPED) | VIEW(assigned) | VIEW | VIEW |
| Attendance (record) | NONE | CREATE (own placement) | CREATE (assigned) | CREATE | CREATE |
| Supervision visits (record/manage) | VIEW(OWN) | NONE | CREATE, UPDATE (assigned) | VIEW | VIEW |
| Documents (upload/view/download) | CREATE, VIEW(OWN) | VIEW, GET (SCOPED) | VIEW, GET (assigned) | VIEW | VIEW |
| Documents (verify/reject) | NONE | NONE | NONE | APPROVE, REJECT | APPROVE, REJECT |
| Final report (create/submit draft) | CREATE, UPDATE(OWN) | NONE | VIEW(assigned) | VIEW | VIEW |
| Final report (review/approve/reject) | NONE | NONE | APPROVE, REJECT (assigned) | APPROVE, REJECT | APPROVE, REJECT |
| Company evaluation (fill/submit) | VIEW(OWN) | CREATE, UPDATE (own placement) | NONE | VIEW, UPDATE | VIEW |
| Company evaluation (passwordless token) | — public token route (company-facing; single-use, expiry-aware) |
| Academic evaluation (fill/submit) | VIEW(OWN) | NONE | CREATE, UPDATE (assigned) | VIEW, UPDATE | VIEW |
| Defense sessions (manage/schedule) | NONE | NONE | NONE | CREATE, UPDATE | CREATE, UPDATE |
| Defense sessions (view) | VIEW(OWN, scoped) | VIEW (scoped) | VIEW (panel) | VIEW | VIEW |
| Defense panel (add members) | NONE | NONE | NONE | CREATE | CREATE |
| Defense scores (submit) | NONE | NONE | CREATE (panel member) | CREATE (panel/coordinator) | CREATE (panel/coordinator) |
| Final result (calculate) | VIEW(OWN) | NONE | NONE | CREATE | CREATE |
| Final result (approve) | NONE | NONE | APPROVE (advisor) | NONE | APPROVE (authority `NEEDS UNIVERSITY CONFIRMATION`) |
| Grade configuration (manage) | NONE | NONE | NONE | CREATE, UPDATE | CREATE, UPDATE |
| Notifications | VIEW, UPDATE(OWN) | VIEW, UPDATE(OWN) | VIEW, UPDATE(OWN) | VIEW, UPDATE(OWN) | VIEW, UPDATE(OWN) |
| Profile | VIEW, UPDATE(OWN) | VIEW, UPDATE(OWN) | VIEW, UPDATE(OWN) | VIEW, UPDATE(OWN) | VIEW, UPDATE(OWN) |
| Audit logs | NONE | NONE | NONE | VIEW | VIEW |
| Analytics | NONE | NONE | NONE | VIEW | VIEW |
| Catalog lookups (departments, academic-years, semesters) | VIEW | VIEW | VIEW | VIEW | VIEW |
| Company supervisors (accounts) | NONE | VIEW(OWN profile) | NONE | CREATE, UPDATE, STATUS | CREATE, UPDATE, STATUS |

Notes:

- `LIMITED` transitions mirror the actor columns in [workflows.md](/docs/api/workflows.md)
  (e.g. student WITHDRAWN/CANCELLED; company supervisor COMPANY_ACCEPTED).
- Frontend rendering of an action (button/menu) always follows this matrix, but the backend
  remains authoritative — a hidden button is never a security control (ADR-FE-02).
- Grade weights and workload limits are read from configuration, never hard-coded in UI
  (ADR-FE-11).

## 9. Route Guard Summary

Route guards enforce: authenticated user → role → resource scope (§8 of
[routes.md](/docs/frontend/routes.md)). Inaccessible features are hidden and guarded; direct
URL access resolves to `/unauthorized` or `404` (no existence leak).