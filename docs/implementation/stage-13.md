# Stage 13 — Evaluation Management & Digital Assessment

**Status: ✅ COMPLETE**
**Date: September 11, 2026**

---

## 1. Implemented Features

Stage 13 implements the backend/API layer for structured internship evaluation management using the existing `Evaluations`, `EvaluationTemplate`, `EvaluationCriterion`, and `EvaluationScore` models from the Prisma schema.

### Evaluation Templates
- List active templates with full criteria details
- Get single template by ID (criteria in deterministic display order)
- Filter by `evaluationType` and `isActive`
- Server loads criteria from DB; client cannot modify `maxScore`

### COMPANY Evaluation
- Company supervisors create/edit evaluations scoped to their organization's placements
- Only ACTIVE placements accept new evaluations
- Score entry validated against authoritative DB criterion maximums
- Duplicate in-progress evaluations (DRAFT/SUBMITTED) are blocked per placement per evaluator
- New evaluation allowed after previous reaches REVIEWED or PUBLISHED

### ACADEMIC Evaluation
- Academic supervisors create/edit evaluations for placements where they hold an **APPROVED** SupervisorAssignment
- PROPOSED, REJECTED, or CANCELLED assignments do not grant write authority
- Score entry and validation identical to COMPANY path

### Score Entry and Validation
- `score >= 0` required
- `score <= criterion.maxScore` enforced server-side
- Unknown criterion IDs rejected
- Criteria from another template rejected
- Duplicate criterion in a single request rejected
- Non-numeric score rejected at Zod validator layer
- `totalScore` recalculated from DB after every upsert (not trusted from client)
- `percentage = (totalScore / sum(maxScore)) * 100` — available post-calculation

### Evaluation Workflow
```
DRAFT → SUBMITTED → REVIEWED → PUBLISHED
```
- **DRAFT**: Evaluator can edit comments and scores
- **SUBMITTED**: Evaluator submits; required criteria must all be scored first
- **REVIEWED**: Coordinator marks reviewed (SUBMITTED → REVIEWED)
- **PUBLISHED**: Coordinator publishes (REVIEWED → PUBLISHED)
- Students can see evaluations once status reaches SUBMITTED or later

### Status Transition Guards
- Editing a non-DRAFT evaluation is rejected (422)
- Ownership checked before status to prevent unauthorized information leakage
- Submitting without all required criteria scored is rejected (422)
- Coordinator review requires SUBMITTED status
- Coordinator publish requires REVIEWED status
- Invalid transitions return 422 with a clear message

---

## 2. API Endpoints

### Evaluation Templates

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v1/evaluation-templates` | Authenticated | List templates (filterable by type/active) |
| GET | `/api/v1/evaluation-templates/:id` | Authenticated | Get template with all criteria |

### Evaluations

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v1/evaluations` | Authenticated | List (role-scoped) |
| GET | `/api/v1/evaluations/:id` | Authenticated | Get one (role-scoped) |
| POST | `/api/v1/evaluations` | COMPANY_SUPERVISOR / ACADEMIC_SUPERVISOR | Create evaluation |
| PATCH | `/api/v1/evaluations/:id` | COMPANY_SUPERVISOR / ACADEMIC_SUPERVISOR | Update DRAFT evaluation |
| POST | `/api/v1/evaluations/:id/submit` | COMPANY_SUPERVISOR / ACADEMIC_SUPERVISOR | Submit evaluation |
| POST | `/api/v1/evaluations/:id/review` | COORDINATOR | Mark SUBMITTED → REVIEWED |
| POST | `/api/v1/evaluations/:id/publish` | COORDINATOR | Mark REVIEWED → PUBLISHED |

### Query Parameters (list endpoints)

| Parameter | Type | Description |
|-----------|------|-------------|
| `placementId` | UUID | Filter by placement |
| `evaluationType` | `COMPANY` \| `ACADEMIC` \| `DEFENSE` | Filter by type |
| `status` | `DRAFT` \| `SUBMITTED` \| `REVIEWED` \| `PUBLISHED` | Filter by status |
| `page` | integer ≥ 1 | Pagination (default 1) |
| `limit` | integer 1–100 | Page size (default 20) |
| `sortBy` | `createdAt` \| `submittedAt` \| `status` \| `totalScore` | Sort field |
| `sortOrder` | `asc` \| `desc` | Sort direction (default `desc`) |

---

## 3. Evaluation Workflow

```
                 ┌──────────────────────────────────┐
                 │  Company/Academic Supervisor       │
                 └─────────────┬────────────────────┘
                               │ POST /evaluations
                               ▼
                          ┌─────────┐
                          │  DRAFT  │ ← PATCH /:id (scores/comments)
                          └────┬────┘
                               │ POST /:id/submit
                               ▼
                        ┌──────────────┐
                        │  SUBMITTED   │
                        └──────┬───────┘
                               │ POST /:id/review (Coordinator)
                               ▼
                        ┌──────────────┐
                        │  REVIEWED    │
                        └──────┬───────┘
                               │ POST /:id/publish (Coordinator)
                               ▼
                        ┌──────────────┐
                        │  PUBLISHED   │ ← students can view
                        └──────────────┘
```

---

## 4. Authorization Matrix

| Action | STUDENT | COMPANY_SUPERVISOR | ACADEMIC_SUPERVISOR | HOD | COORDINATOR |
|--------|---------|-------------------|--------------------|----|-------------|
| List evaluations | Own (SUBMITTED+) | Org-scoped | Assigned placements | Dept-scoped | All |
| Get evaluation | Own (SUBMITTED+) | Org-scoped | Assigned placements | Dept-scoped | All |
| Create COMPANY eval | ✗ | Own org, ACTIVE placement | ✗ | ✗ | ✗ |
| Create ACADEMIC eval | ✗ | ✗ | APPROVED assignment, ACTIVE | ✗ | ✗ |
| Update DRAFT | ✗ | Own eval only | Own eval only | ✗ | ✗ |
| Submit | ✗ | Own eval only | Own eval only | ✗ | ✗ |
| Review (SUBMITTED→REVIEWED) | ✗ | ✗ | ✗ | ✗ | ✓ |
| Publish (REVIEWED→PUBLISHED) | ✗ | ✗ | ✗ | ✗ | ✓ |
| List templates | ✓ | ✓ | ✓ | ✓ | ✓ |

**Key security rules:**
- Company supervisor identity derived from `CompanySupervisorProfile` via authenticated user — never trusted from client
- Academic supervisor authority requires an **APPROVED** `SupervisorAssignment` — PROPOSED/REJECTED/CANCELLED do not count
- HOD scope is enforced via `HodProfile.departmentId` — client-supplied `departmentId` cannot override
- Students see only SUBMITTED/REVIEWED/PUBLISHED evaluations; DRAFT is invisible
- Ownership is verified before status to prevent leaking evaluation state to unauthorized users

---

## 5. Score Validation

All score validation is server-side:

1. **criterion must belong to the evaluation's template** — foreign template criteria are rejected with 422
2. **score ≥ 0** — negative scores rejected with 422
3. **score ≤ criterion.maxScore** — over-limit scores rejected with 422; `maxScore` from DB only
4. **no duplicate criterionId in a single request** — 422
5. **no unknown criterionId** — 422
6. **non-numeric score** — caught by Zod validator (422)
7. **client-supplied maxScore is ignored** — only the DB value is authoritative

`totalScore` is recalculated by summing all `EvaluationScore.score` values for the evaluation after every upsert operation. Client-provided totals are never stored directly.

---

## 6. Template / Criterion Handling

- Templates are loaded server-side using `evaluationTemplateId` from the request
- Template must have `isActive = true`; inactive templates return 404
- Template `evaluationType` must match the requested `evaluationType`; mismatch returns 422
- Criteria are loaded in `displayOrder ASC` for deterministic display
- Criteria are served with `maxScore`, `weight`, `isRequired` — these cannot be altered by the client
- Required criteria (`isRequired = true`) must all have scores before an evaluation can be submitted
- If a template is later deactivated, existing evaluations retain their template reference for historical accuracy

---

## 7. Audit Logging

All significant actions are logged via the existing `auditService`:

| Event | Audit Action |
|-------|-------------|
| Evaluation created | `EVALUATION_CREATED` |
| Evaluation updated (scores/comments) | `EVALUATION_UPDATED` |
| Evaluation submitted | `EVALUATION_SUBMITTED` |
| Evaluation marked reviewed | `EVALUATION_REVIEWED` |
| Evaluation published | `EVALUATION_PUBLISHED` |

Audit records include: `userId`, `entityType: 'Evaluation'`, `entityId`, `oldValue`, `newValue`, `ipAddress`.

---

## 8. Database Changes

**No schema changes were made.**

All Stage 13 functionality was implemented using the existing schema models:
- `Evaluations` — evaluation records
- `EvaluationTemplate` — evaluation templates with type and totalPoints
- `EvaluationCriterion` — scoring criteria with maxScore, weight, displayOrder
- `EvaluationScore` — individual criterion scores with unique(evaluationId, criterionId)
- `EvaluationStatus` enum — DRAFT / SUBMITTED / REVIEWED / PUBLISHED
- `EvaluationType` enum — COMPANY / ACADEMIC / DEFENSE

---

## 9. Security / IDOR Tests

The test suite (`tests/stage13-smoke.mjs`) covers 112 assertions:

| Section | Coverage |
|---------|----------|
| A. Authentication | 4 assertions — unauthenticated access denied across all endpoints |
| B. Template API | 8 assertions — list, get, filter, criteria exposure |
| C. COMPANY evaluation | 14 assertions — create, duplicate block, score update, totalScore, submit, edit-after-submit |
| D. ACADEMIC evaluation | 10 assertions — create with inline scores, update, submit, unassigned blocked |
| E. Coordinator workflow | 8 assertions — review, publish, invalid transitions, non-coordinator blocked |
| F. Student access | 8 assertions — visible/hidden by status, cannot create/submit, cross-student blocked |
| G. Score validation | 10 assertions — negative, over-max, unknown criterion, wrong template, duplicate, zero, boundary |
| H. Company supervisor IDOR | 8 assertions — org B blocked on org A, inactive supervisor, fake placement |
| I. Academic supervisor IDOR | 8 assertions — unassigned, proposed-only, update/submit another's eval |
| J. HOD IDOR | 6 assertions — own dept, cross-dept blocked, cannot create/submit |
| K. Coordinator read access | 6 assertions — list all, read any, filter, cannot impersonate |
| L. Active placement rule | 4 assertions — non-ACTIVE blocked, inactive template, wrong type |
| M. Workflow transition guards | 8 assertions — re-submit, publish-without-review, fake IDs |
| N. DEFENSE type blocked | 2 assertions — blocked for both supervisor types |
| O. Regression Stages 08–12 | 6 assertions — orgs, placements, acceptance, assignments, activities, progress |

---

## 10. Regression Tests

All run on fresh server instances (each with a full server restart to reset rate limits):

| Suite | Result |
|-------|--------|

| Stage 10 | **66/66 passed** |
| Stage 11 | **81/81 passed** |
| Stage 11 HOD Security | **61/61 passed** |
| Stage 12 | **118/118 passed** |
| **Stage 13** | **112/112 passed** |

---

## 11. Files Created / Modified

### Created
| File | Description |
|------|-------------|
| `server/src/validators/evaluationValidators.js` | Zod validators for all evaluation endpoints |
| `server/src/services/evaluationService.js` | Business logic: list, get, create, update, submit, review, publish; template & score validation |
| `server/src/controllers/evaluationController.js` | Express controller — thin delegation to service |
| `server/src/routes/v1/evaluationRoutes.js` | Route definitions; exports `templateRouter` and `evaluationRouter` |
| `server/tests/stage13-smoke.mjs` | 112-assertion smoke/security test suite |
| `docs/implementation/stage-13.md` | This document |

### Modified
| File | Change |
|------|--------|
| `server/src/routes/v1/index.js` | Mounted `/evaluation-templates` and `/evaluations` routers |
| `server/src/services/auditService.js` | Added `EVALUATION_CREATED`, `EVALUATION_UPDATED`, `EVALUATION_REVIEWED`, `EVALUATION_PUBLISHED` constants; consolidated `EVALUATION_SUBMITTED` (was duplicated) |

---

## 12. Known Limitations

- **DEFENSE evaluations** — The `EvaluationType.DEFENSE` value exists in the schema and is preserved in data, but Stage 13 blocks creation of new DEFENSE evaluations. Defense management is out of scope for this stage.
- **Template management** (create/update/deactivate templates) is not implemented; templates must be seeded directly in the database or created through an admin tool.
- **Score deletion** — individual score deletion is not exposed via API; scores can only be updated by PATCHing the evaluation with a new value for the same `criterionId`.
- **HOD create/submit** — HODs are read-only in Stage 13. If a future policy grants HODs evaluation authority, the route guard would need updating.
- **Rate limiting** — running all test suites consecutively exhausts the in-memory login rate limiter (20 requests per 15 min). Each suite requires a fresh server instance.

---

## 13. Unresolved University Policy Decisions

The following decisions are **NOT implemented** in Stage 13 and require confirmation before implementation:

| Item | Status |
|------|--------|
| **Final grade aggregation** | NOT implemented. Stage 13 only manages individual evaluations. |
| **Grade weighting** (e.g. 40% company / 20% academic / 40% defense) | NOT implemented. `GradeConfiguration` model exists in schema but is not used. |
| **Final result approval workflow** | NOT implemented. Belongs to a later stage. |
| **Defense evaluation management** | NOT implemented. Defense sessions/panels/scores are out of scope. |
| **Universal internship duration** | NOT hardcoded anywhere in Stage 13. Duration is never assumed. |
| **Frontend / React pages** | NOT implemented. Backend/API only. |
| **Notification triggers** (email, in-app) | NOT implemented. Notification model exists but not used in Stage 13. |
| **Coordinator editing evaluations** | Not authorized. Coordinators are read-only + workflow approvers only. |
| **Re-evaluation after PUBLISHED** | A new DRAFT can be created after REVIEWED/PUBLISHED is reached, but university policy on whether this is allowed is unconfirmed. |
| **Score weight vs maxScore in totalScore** | `totalScore` is currently a raw sum of scores. Whether `weight` should be factored into the total is unconfirmed by university policy. |
