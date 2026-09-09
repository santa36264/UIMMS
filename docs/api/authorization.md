# UIMMS API Authorization

Stage 05 — API Specification & Contract Design.

## 1. Roles

The five primary operational roles map to the `UserRole` enum. No additional operational
roles are introduced unless required by the existing architecture.

| Role | Enum value | Scope |
| ---- | ---------- | ----- |
| Student | `STUDENT` | Only their own internship information |
| Company Supervisor | `COMPANY_SUPERVISOR` | Only students/placements in their authorized organization placement relationships |
| Academic Supervisor | `ACADEMIC_SUPERVISOR` | Only students they are assigned to supervise |
| Internship Coordinator | `COORDINATOR` | Internship records across participating departments |
| Head of Department | `HOD` | Department-level internship information + required approvals |

A user may hold multiple roles via `UserRoleAssignment`.

## 2. Authorization Levels

Endpoint specs use these levels:

| Level | Meaning |
| ----- | ------- |
| `PUBLIC` | No authentication required (e.g. health, public support-letter verification). |
| `AUTHENTICATED` | Any valid non-inactive authenticated user. |
| `STUDENT` | Authenticated user with the STUDENT role (plus ownership scope). |
| `COMPANY_SUPERVISOR` | Authenticated user with COMPANY_SUPERVISOR role (plus org/placement scope). |
| `ACADEMIC_SUPERVISOR` | Authenticated user with ACADEMIC_SUPERVISOR role (plus assignment scope). |
| `COORDINATOR` | Authenticated user with COORDINATOR role. |
| `HOD` | Authenticated user with HOD role. |
| Admin-style (`COORDINATOR, HOD`) | Either COORDINATOR or HOD (for management endpoints). |

Where an endpoint needs **ownership** or **organizational scope**, it is documented explicitly
(e.g. "own record only", "own organization placements only").

## 3. Data Scope (Ownership) — critical access boundaries

> No role receives unrestricted database access through the API. Server-side checks always
> verify ownership/organization scope, never relying on the frontend.

### Student

- Can access only **their own** profiles, placement requests, placements, logbook, weekly
  reports, attendance, documents, evaluations, support letters, and final results.
- Cannot access another student's records even if they know the ID.
- Enforcement: filter queries by the authenticated user's `StudentProfile.id`.

### Company Supervisor

- Can access only students/placements where their `CompanySupervisorProfile` is the placement's
  `companySupervisorId` (i.e. the supervisor responsible for that specific placement).
- Cannot see students from another university (all UIMMS students belong to the one university
  by design, but a supervisor only sees those in their own org placement relationships).
- Cannot automatically see an unrelated organization — access is through their own
  profile → organization → placement relationship, not a blanket organization grant.
- An **inactive** company supervisor (`isActive = false`) can still read historical
  placements/evaluations but cannot perform new active operations (e.g. new evaluations,
  new acceptances).

### Academic Supervisor

- Can access only students/placements where they have a `SupervisorAssignment` (`APPROVED`).
- Enforcement: filter by `SupervisorAssignment.academicSupervisorId = <own profile id>` and
  relevant placement.

### Coordinator

- Can access internship records across participating departments (view, manage, approve,
  monitor, report). Coordinates organizations, requests, placements, support letters,
  supervisor proposals, defense scheduling, dashboards, analytics.

### HOD

- Can access department-level internship information and required approval information
  (supervisor-assignment approval, final-result approval where policy requires).
- HOD does not automatically inherit every Coordinator task; permissions are finalized in
  the authorization stage.

## 4. Ownership / Scope Enforcement Patterns

- **Own-record pattern:** `where: { studentProfile: { userId: req.user.id } }`.
- **Organization-scope pattern (company supervisor):** `where: { companySupervisorId: <own profile id> }`.
- **Assignment-scope pattern (academic supervisor):**
  `where: { placements: { some: { supervisorAssignments: { some: { academicSupervisorId: <own id>, status: 'APPROVED' } } } } }`.
- **Cross-cut organization/department/year filters** for COORDINATOR/HOD are optional query
  filters, not scope boundaries.

## 5. Endpoint Authorization Summary

| Endpoint group | Min auth |
| -------------- | -------- |
| `/auth/login`, `/auth/refresh` | PUBLIC |
| `/auth/me`, `/auth/logout` | AUTHENTICATED |
| `GET /public/support-letters/:code` | PUBLIC |
| `/users/me` GET/PATCH | AUTHENTICATED (own record) |
| `/dashboard/*` | AUTHENTICATED (role-specific) |
| `/notifications` | AUTHENTICATED (own) |
| `/departments`, `/academic-years`, `/semesters` GET | AUTHENTICATED |
| Departments/academic-years management | COORDINATOR, HOD |
| `/organizations` GET | AUTHENTICATED |
| `/organizations` POST/PATCH | COORDINATOR, HOD |
| `/company-supervisors` GET | AUTHENTICATED (scope-filtered) |
| `/company-supervisors` POST/PATCH/status | COORDINATOR, HOD |
| `/opportunities` GET | AUTHENTICATED |
| `/opportunities` POST/PATCH | COORDINATOR, HOD (or COMPANY_SUPERVISOR for own org where appropriate) |
| `/placement-requests` POST (create) | STUDENT |
| `/placement-requests` review/approve | COORDINATOR, HOD |
| `/placements` GET | AUTHENTICATED (role-scoped) |
| `/placements` POST/PATCH | COORDINATOR, HOD |
| `/placements/:id/status` | COORDINATOR, HOD (see workflows) |
| `/placements/:id/support-letter` | COORDINATOR, HOD |
| `/supervisor-assignments` POST (propose) | COORDINATOR |
| `/supervisor-assignments` approve/reject | HOD |
| `/activities`, `/weekly-reports` student POST | STUDENT |
| `/attendance` POST | COORDINATOR, HOD, ACADEMIC_SUPERVISOR |
| `/visits` POST | ACADEMIC_SUPERVISOR |
| `/placements/:id/company-evaluation` | COMPANY_SUPERVISOR (own placement) / magic-link token |
| `/placements/:id/academic-evaluation` | ACADEMIC_SUPERVISOR (assigned) |
| `/defense-sessions` management | COORDINATOR, HOD |
| `/defense-sessions` scores | panel member (AUTHENTICATED) |
| `/final-result` | COORDINATOR, HOD (see grade workflow) |
| `/grade-configurations` management | COORDINATOR, HOD |
| `/audit-logs` | COORDINATOR, HOD |
| `/analytics/*` | COORDINATOR, HOD |

## 6. Mass Assignment Prevention

- `PATCH` endpoints accept only enumerable, allow-listed fields (Zod object with strict keys).
- Creates use dedicated DTOs; client cannot set `id`, `createdAt`, `updatedAt`, `passwordHash`,
  or approval timestamps/actors directly.
- Approval fields (`approvedAt`, `approvedByUserId`, etc.) are set server-side only.

## 7. Reference

- Roles enum: `server/prisma/schema.prisma` → `enum UserRole`.
- Profile relations: `User.studentProfile`, `User.companySupervisorProfile`,
  `User.academicSupervisorProfile` (all optional, 1:1).
