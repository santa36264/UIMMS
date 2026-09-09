# Stage 08 — Organization & Placement Request Foundation

Implementation record for UIMMS Stage 08. Backend/API only; no React feature pages.

## Implemented modules

| Module | Service | Controller | Validators | Routes |
| --- | --- | --- | --- | --- |
| Organizations + contacts | `services/organizationService.js` | `controllers/organizationController.js` | `validators/organizationValidators.js` | `routes/v1/organizationRoutes.js` |
| Company supervisors | `services/companySupervisorService.js` | `controllers/companySupervisorController.js` | `validators/companySupervisorValidators.js` | `routes/v1/companySupervisorRoutes.js` |
| Placement requests | `services/placementRequestService.js` | `controllers/placementRequestController.js` | `validators/placementRequestValidators.js` | `routes/v1/placementRequestRoutes.js` |

Shared helpers extended:

- `utils/pagination.js` — `getPaginationMeta(total, page, limit)` and `buildSortedOrder(sortBy, sortOrder, allowed, fallback)`. Never passes arbitrary client field names into Prisma `orderBy`.
- `utils/apiResponse.js` — `success()` now accepts an optional `meta` payload (Stage 05 pagination contract).
- `services/auditService.js` — `AuditAction` extended with Stage 08 events (ORGANIZATION_CREATED/UPDATED/DEACTIVATED, CONTACT_ADDED/UPDATED/DEACTIVATED, COMPANY_SUPERVISOR_CREATED/UPDATED/DEACTIVATED, PLACEMENT_REQUEST_CREATED/UPDATED/SUBMITTED/CANCELLED/REVIEW_STARTED/APPROVED/REJECTED).

## Implemented endpoints

All under `/api/v1`, following Stage 07 conventions (authenticate → authorize → validate).

### Organizations

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| POST | `/organizations/` | COORDINATOR, HOD | Creates persistent organization |
| GET | `/organizations/` | AUTHENTICATED | Search/filter (name, type, city, active), pagination, allowlisted sort (name, createdAt) |
| GET | `/organizations/:id` | AUTHENTICATED | 404 hides absent org |
| PATCH | `/organizations/:id` | COORDINATOR, HOD | Name, type, city, website, isActive; deactivation audited |
| POST | `/organizations/:id/contacts` | COORDINATOR, HOD | Transactional; `isPrimary: true` demotes other primary contacts in the same org |
| GET | `/organizations/:id/contacts` | AUTHENTICATED | Contacts scoped to the org |
| PATCH | `/organizations/:id/contacts/:contactId` | COORDINATOR, HOD | Update / deactivate (`isActive: false`); history preserved, no physical delete |

### Company supervisors

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| POST | `/company-supervisors/` | COORDINATOR, HOD | Creates User + CompanySupervisorProfile; `temporaryPassword` required; duplicate email → 409 |
| GET | `/company-supervisors/` | COORDINATOR, HOD | Paginated list with search (name, email, organization), filter by organization, allowlisted sort (name on `user`, email, createdAt) |
| GET | `/company-supervisors/me` | COMPANY_SUPERVISOR | Own profile |
| GET | `/company-supervisors/me/students` | COMPANY_SUPERVISOR | Students awaiting supervisor assignment |
| GET | `/company-supervisors/me/placements` | COMPANY_SUPERVISOR | Placements per this supervisor (deferred lifecycle → currently empty) |
| GET | `/company-supervisors/:id` | COORDINATOR, HOD | Detail; COMPANY_SUPERVISOR only own id; others → 404 |
| PATCH | `/company-supervisors/:id/status` | COORDINATOR, HOD | `isActive` toggle; deactivation audited, history preserved |

### Placement requests

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| POST | `/placement-requests/` | STUDENT | Creates DRAFT; student identity derived from token (never from body); exactly one of `organizationId` / `opportunityId`; `academicYearId` required |
| GET | `/placement-requests/` | AUTHENTICATED | Students see only own; COORDINATOR/HOD see all; filters (status, organization, department) + pagination + allowlisted sort |
| GET | `/placement-requests/:id` | AUTHENTICATED | 404 hides other students' requests |
| PATCH | `/placement-requests/:id` | STUDENT (owner) | Edits submitted fields (`organizationId`/`opportunityId`, `reason`, `requestedSupervisorId`, `academicYearId`); cannot change status |
| POST | `/placement-requests/:id/submit` | STUDENT (owner) | DRAFT → SUBMITTED; sets `submittedAt` |
| POST | `/placement-requests/:id/cancel` | STUDENT (owner), COORDINATOR, HOD | DRAFT/SUBMITTED → CANCELLED; audited |
| POST | `/placement-requests/:id/start-review` | COORDINATOR, HOD | SUBMITTED → UNDER_REVIEW; sets `reviewStartedByUserId` |
| POST | `/placement-requests/:id/approve` | COORDINATOR, HOD | UNDER_REVIEW → APPROVED; sets `reviewedByUserId`/`reviewedAt`; does NOT create a Placement |
| POST | `/placement-requests/:id/reject` | COORDINATOR, HOD | UNDER_REVIEW → REJECTED; `rejectionReason` required; sets `reviewedByUserId`/`reviewedAt` |

## Authorization rules enforced (server-authoritative)

- Management routes are gated by `requireRole('COORDINATOR', 'HOD')`. Reads are `AUTHENTICATED`.
- STUDENT: create own requests, read only own requests; cannot create/manage organizations, contacts, or supervisors (403); cannot review (403).
- COMPANY_SUPERVISOR: read own profile/students/placements only; cannot manage organizations (403); viewing another supervisor → 404 (existence hidden).
- ACADEMIC_SUPERVISOR: cannot review placement requests (403).
- HOD: only what the permission map grants (management + review), not everything by default.
- No new permissions added to the Stage 05 permission registry; roles are enforced directly.

## Placement-request workflow implemented

Explicit service-layer action endpoints (per Module 5, "client must NOT directly choose a final status through an unrestricted update endpoint") rather than a status-carrying PATCH.

Strict state machine (invalid transitions → `409 CONFLICT`):

```
DRAFT         --submit-->     SUBMITTED   (submittedAt set)
SUBMITTED     --start-review-> UNDER_REVIEW
UNDER_REVIEW  --approve-->    APPROVED    (reviewedByUserId/reviewedAt; NO Placement created — deferred)
UNDER_REVIEW  --reject-->     REJECTED    (rejectionReason required)
DRAFT         --cancel-->     CANCELLED
SUBMITTED     --cancel-->     CANCELLED
```

History preservation: rejected/cancelled requests remain retrievable; approvals never overwrite prior requests. Audits are written for create, submit, cancel, start-review, approve, reject (`AuditAction.PLACEMENT_REQUEST_*`), and approval rows are linked to the request entity.

## Organization / company-supervisor behavior implemented

- Organizations are persistent and **not** department-scoped: one org referenced by many requests from students across departments; verified temporally.
- One organization supports **many** company supervisors; one supervisor supports many students (per-existing-schema capability; no org-wide supervisor forced).
- A placement request is deliberately **not** converted into a `Placement` — that belongs to a later lifecycle stage.
- `temporaryPassword` is required to create a supervisor account because account invitation/activation is not part of the current contract; it is Argon2id-hashed and never returned or logged. Duplicate email → 409 (P2002 mapped by the Stage 07 error handler).
- Deactivation (`isActive: false`) is the only removal path; records and history are preserved for organizations, contacts, and supervisors.
- Supervisor `firstName`/`lastName` sorting is performed on the nested `user` relation (`profileOrderBy`/`studentNameOrderBy` helpers), since a naive `buildSortedOrder` would produce an invalid Prisma `orderBy`.

## Files created

- `server/src/utils/pagination.js`
- `server/src/validators/organizationValidators.js`
- `server/src/services/organizationService.js`
- `server/src/controllers/organizationController.js`
- `server/src/routes/v1/organizationRoutes.js`
- `server/src/validators/companySupervisorValidators.js`
- `server/src/services/companySupervisorService.js`
- `server/src/controllers/companySupervisorController.js`
- `server/src/routes/v1/companySupervisorRoutes.js`
- `server/src/validators/placementRequestValidators.js`
- `server/src/services/placementRequestService.js`
- `server/src/controllers/placementRequestController.js`
- `server/src/routes/v1/placementRequestRoutes.js`

## Files modified

- `server/src/routes/v1/index.js` — mounted `/organizations`, `/company-supervisors`, `/placement-requests`.
- `server/src/utils/apiResponse.js` — `success()` supports `meta`.
- `server/src/services/auditService.js` — extended `AuditAction`.

## Tests executed

Live endpoint smoke harness against the running server (disposable users/orgs; cleaned up afterwards; DB verified clean afterward):

`C:\Users\semre\AppData\Local\Temp\opencode\uiimms-stage08-smoke.mjs`

**Result: 66 passed, 0 failed.** Covers all items required by the Stage 08 testing section: org create/deny/pagination/search, contact add/demotion/deactivation, supervisor create/409/400/login/own-profile/deactivation/404-hiding, placement-request create, no studentId spoofing (422), own-scope reads, submit/double-submit, edit-without-status, review → approve/reject, invalid transitions (409), reject-without-reason (422), cancel, history preservation, same org referenced by multiple departments, organization deactivation, and audit-event presence for every Stage 08 action.

## Validation commands and results (all actual)

| Command | Result |
| --- | --- |
| `node --check` on all new/modified JS | PASS (all files) |
| `npm run verify` | PASS (`env OK`) |
| `npx prisma validate` | PASS (schema valid) |
| `npx prisma generate` | PASS (Prisma Client v5.22.0 regenerated) |
| `npx prisma migrate status` | PASS ("Database schema is up to date!" — no drift) |
| Route import/app startup smoke | PASS (all 22 endpoints registered under `/api/v1`) |
| Live endpoint smoke | PASS (66/66) |

Confirmed: auth login/refresh/logout unaffected; no schema or migration changes; no raw Prisma errors returned to clients.

## Known limitations / intentionally deferred

- Account invitation/activation for company supervisors is not implemented by the contract; creation therefore requires `temporaryPassword` (documented, 400 if absent). The supervisor must change it on first login (existing Stage 07 auth may enforce this).
- `POST /placement-requests/:id/approve` does **not** create a `Placement` record (deferred to the placement-lifecycle stage per Module 5/STAGE BOUNDARY).
- `/company-supervisors/me/placements` returns an empty list until the placement lifecycle exists.
- Seed organizations use a fixed all-zero-zeros UUID that does not satisfy Zod's v1–5-format UUID check; such seeds cannot be passed as `organizationId` (422). Real organizations receive valid v4 UUIDs from the database.