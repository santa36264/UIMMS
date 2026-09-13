# Stage 14 — Defense Session Management

**Status: ✅ COMPLETE**
**Date: September 12, 2026**

---

## 1. Implemented Features

Stage 14 implements the backend/API layer for structured defense (viva) management using the existing `DefenseSession`, `DefensePanelMember`, and `DefenseScore` models from the Prisma schema.

### Defense Sessions
- Coordinator and HOD can schedule defense sessions (academic year, department, date, location, optional `maxScore`)
- List with filters: `status`, `dateFrom`, `dateTo`, `departmentId`, `page`, `limit`, `sortBy`, `sortOrder`
- Session is department-scoped; HOD scope is enforced server-side and cannot be bypassed via query params
- Get single session by ID (role-scoped visibility)

### Defense Panel Management
- HOD/Coordinator add members to a panel (user reference + role, default `MEMBER`)
- Only active HOD/academic-supervisor users are eligible panel members; students and company supervisors are rejected (422)
- Duplicate memberships rejected (409)
- Members can be removed while the session is still open
- Panel identity is always derived server-side from the authenticated user for scoring

### Defense Scores
- Panel members record per-placement scores on a session
- `score >= 0` enforced
- `score <= session.maxScore` enforced server-side (when `maxScore` is set)
- Client-supplied `panelMemberId` / criterion fields are rejected (mass-assignment guard)
- Placement must belong to the session's department (422 otherwise)
- Duplicate score (same session + placement + panel member) rejected (409)
- Recording panel member may update their own score; other members cannot (403)
- List returns scores plus per-placement totals:
  - `totalScore` = plain sum of the placement's defense scores
  - `totalMaximumScore` = `session.maxScore × panelCount` (when `maxScore` is set)
  - `percentage` = `(totalScore / totalMaximumScore) × 100` (only when `maxScore` is set)

### Defense Workflow
```
SCHEDULED → IN_PROGRESS → COMPLETED
     │              │
     └──── CANCELLED ┘   (from SCHEDULED or IN_PROGRESS)
```
- Start: `SCHEDULED → IN_PROGRESS` (management only)
- Complete: `IN_PROGRESS → COMPLETED` (management only)
- Cancel: `SCHEDULED/IN_PROGRESS → CANCELLED` (management only)
- Invalid transitions rejected (422)
- Metadata updates, panel changes, and score entry/update blocked once the session is `COMPLETED` or `CANCELLED` (422)

---

## 2. API Endpoints

### Defense Sessions

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/v1/defense-sessions` | Authenticated | List (role-scoped, filterable) |
| GET | `/api/v1/defense-sessions/:id` | Authenticated | Get one (role-scoped) |
| POST | `/api/v1/defense-sessions` | COORDINATOR / HOD | Schedule a session |
| PATCH | `/api/v1/defense-sessions/:id` | COORDINATOR / HOD | Update metadata (open sessions only) |
| POST | `/api/v1/defense-sessions/:id/start` | COORDINATOR / HOD | SCHEDULED → IN_PROGRESS |
| POST | `/api/v1/defense-sessions/:id/complete` | COORDINATOR / HOD | IN_PROGRESS → COMPLETED |
| POST | `/api/v1/defense-sessions/:id/cancel` | COORDINATOR / HOD | → CANCELLED |
| GET | `/api/v1/defense-sessions/:id/panel-members` | Authenticated | Panel roster (role-scoped) |
| POST | `/api/v1/defense-sessions/:id/panel-members` | COORDINATOR / HOD | Add member |
| DELETE | `/api/v1/defense-sessions/:id/panel-members/:memberId` | COORDINATOR / HOD | Remove member |
| GET | `/api/v1/defense-sessions/:id/scores` | Authenticated | Scores + per-placement totals |
| POST | `/api/v1/defense-sessions/:id/scores` | Panel member | Record a score |
| PATCH | `/api/v1/defense-sessions/:id/scores/:scoreId` | Recording member | Update own score |

### Query Parameters (list endpoint)

| Parameter | Type | Description |
|-----------|------|-------------|
| `status` | `SCHEDULED` \| `IN_PROGRESS` \| `COMPLETED` \| `CANCELLED` | Filter by status |
| `dateFrom` / `dateTo` | ISO datetime (offset-capable) | Filter by defense date range |
| `departmentId` | UUID | Filter by department (HOD scope cannot be widened) |
| `page` | integer ≥ 1 | Pagination (default 1) |
| `limit` | integer 1–100 | Page size (default 20) |
| `sortBy` | `defenseDate` \| `createdAt` \| `status` | Sort field |
| `sortOrder` | `asc` \| `desc` | Sort direction (default `desc`) |

---

## 3. Defense Workflow

```
 SCHEDULED ──start──▶ IN_PROGRESS ──complete──▶ COMPLETED
     │                    │
     └───── cancel ───────┘
           (both allowed)
```

Scoring and panel edits are only permitted while the session is `SCHEDULED` or `IN_PROGRESS`.

---

## 4. Authorization Matrix

| Action | STUDENT | COMPANY_SUPERVISOR | ACADEMIC_SUPERVISOR | HOD | COORDINATOR |
|--------|---------|-------------------|--------------------|----|-------------|
| List sessions | Own scored placements only | Empty list (200) | Member / supervised seen | Dept-scoped | All |
| Get session | Own scored placements (else 404) | 404 | Member / supervises (else 404) | Dept-scoped | All |
| Create / PATCH / start / complete / cancel | ✗ | ✗ | ✗ | Own dept only | ✓ |
| Manage panel (add/remove) | ✗ | ✗ | ✗ | Own dept only | ✓ |
| List panel / scores | Own scope | 404 | Member / supervises (else 404) | Dept-scoped | All |
| Record / update score | ✗ | ✗ | Panel member only | Panel member only | Panel member only |

**Key security rules:**
- HOD department scope derived from `HodProfile.departmentId` — a client-supplied `departmentId` query or body value cannot widen it (403 on cross-department operations)
- Panel membership is derived server-side from the authenticated user — `panelMemberId` body fields are never accepted (rejected with 422 by the strict zod schema)
- A session is visible to a student only when it contains at least one score for one of their placements, otherwise it looks like 404 — prevents existence leak
- An academic supervisor may view a session if they are a panel member OR they hold an APPROVED supervisor assignment on a scored placement
- Company supervisors: list returns an empty array; every other defense route is 403/404
- Score ownership: only the recording panel member may update their own score (403 for everyone else)
- Availability is verified before access to avoid leaking which sessions exist

---

## 5. Score Validation

All score validation is server-side: negative → 422, above `session.maxScore` → 422, non-finite → 422, non-member → 403, unknown placement → 404, cross-department placement → 422, duplicate → 409. Extra/mass-assignment fields are stripped by a `.strict()` zod schema (422).

`totalScore` is always recalculated from the `DefenseScore` rows in the database on read — never trusted from the client.

---

## 6. Audit Logging

All significant defense actions are logged via the existing `auditService`:

| Event | Audit Action |
|-------|-------------|
| Session created | `DEFENSE_SESSION_CREATED` |
| Session metadata updated | `DEFENSE_SESSION_UPDATED` |
| Session started | `DEFENSE_STARTED` |
| Session completed | `DEFENSE_COMPLETED` |
| Session cancelled | `DEFENSE_CANCELLED` |
| Panel member added | `DEFENSE_PANEL_MEMBER_ADDED` |
| Panel member removed | `DEFENSE_PANEL_MEMBER_REMOVED` |
| Score created | `DEFENSE_SCORE_CREATED` |
| Score updated | `DEFENSE_SCORE_UPDATED` |

---

## 7. Database Changes

One schema change was introduced:

`DefenseSession.maxScore` — added as an optional **Float** (PRISMA) / **DOUBLE** (MariaDB), nullable.

- Migration: `prisma/migrations/20260912171421_stage14_defense_max_score/migration.sql`
- When set, scores above `maxScore` are rejected (422) and per-placement totals include `totalMaximumScore` + `percentage`
- When unset (`NULL`), scores are range-checked only against 0, and percentage calculations are omitted (`null`) until a maximum is configured

No other schema/model changes. The existing `DefenseSession`, `DefensePanelMember`, and `DefenseScore` models are used as defined.

---

## 8. Security / IDOR Tests

The test suite (`tests/stage14-smoke.mjs`) covers 105 assertions:

| Section | Coverage |
|---------|----------|
| A. Authentication | 3 — unauthenticated access denied (list/create/scores) |
| B. Student access | 7 — student cannot create/manage/score/transition/update; empty list before scoring |
| C. Coordinator | 6 — lists across departments, get, update metadata (`maxScore`), cannot score without membership |
| D. HOD isolation | 10 — cross-department create/view/manage/update/start/remove blocked (403) |
| E. Academic supervisor | 6 — member views, unrelated supervisor 404/403, cross-session 403 |
| F. Company supervisor | 7 — denied everywhere, empty list |
| G. Panel rules | 8 — duplicate 409, student/supervisor ineligible 422, fake user 404, remove + re-remove 404 |
| H. Defense scores | 15 — negative/over-max 422, fake member 403, mass-assignment 422, cross-defense placement 422, record/update, duplicate 409, ownership 403, totals (175 / 87.5% / 200) |
| H2. Student reads | 5 — student sees own scored session after scoring, cross-student 404 |
| I. Workflow | 20 — valid/invalid transitions, locked edits after COMPLETED, cancel from IN_PROGRESS, fake IDs |
| J. Final grade boundary + audit | 6 — no FinalResult/placement/grade side effects; audit events present |
| O. Regression Stages 08–13 | 7 — assignments, evaluations, placements, activities, weekly reports, attendance, health |

---

## 9. Regression Tests

All run against the rebuilt database with a fresh server instance:

| Suite | Result |
|-------|--------|
| Stage 09 | **52/52 passed** |
| Stage 10 | **66/66 passed** |
| Stage 11 | **81/81 passed** |
| Stage 11 HOD Security | **61/61 passed** |
| Stage 12 | **118/118 passed** |
| Stage 13 | **112/112 passed** |
| **Stage 14** | **105/105 passed** |

**Test harness robustness fixes (test-only):**
- `request()` helpers across suites now use `agent: false` and handle `res` errors — Node 22 defaults to keep-alive sockets which could be reset by the server's idle timeout mid-sequence, crashing a suite with `ECONNRESET`
- `tests/stage09-smoke.mjs` resolved URLs with `new URL(path, BASE)` which dropped the `/api/v1` prefix; aligned with `new URL(\`${BASE}${path}\`)` used by every other suite

---

## 10. Files Created / Modified

### Created
| File | Description |
|------|-------------|
| `server/src/validators/defenseValidators.js` | Zod validators for all defense endpoints (strict, no mass-assignment) |
| `server/src/services/defenseService.js` | Business logic: sessions, panel, scores, workflow, authorization/isolation |
| `server/src/controllers/defenseController.js` | Express controller — thin delegation to service |
| `server/src/routes/v1/defenseRoutes.js` | Route definitions, mounted at `/api/v1/defense-sessions` |
| `server/tests/stage14-smoke.mjs` | 105-assertion smoke/security test suite |
| `docs/implementation/stage-14.md` | This document |

### Modified
| File | Change |
|------|--------|
| `server/prisma/schema.prisma` | Added `maxScore Float?` to `DefenseSession` |
| `server/prisma/migrations/20260912171421_stage14_defense_max_score/migration.sql` | New migration (`ALTER TABLE defense_sessions ADD COLUMN maxScore DOUBLE NULL`) |
| `server/src/routes/v1/index.js` | Mounted `/defense-sessions` router |
| `server/src/services/auditService.js` | Added `DEFENSE_SESSION_CREATED/UPDATED`, `DEFENSE_STARTED/COMPLETED/CANCELLED`, `DEFENSE_PANEL_MEMBER_ADDED/REMOVED`, `DEFENSE_SCORE_CREATED/UPDATED` |
| `server/tests/stage13-smoke.mjs`, `stage12-smoke.mjs`, `stage11-smoke.mjs`, `stage11-hod-security.mjs`, `stage10-smoke.mjs`, `stage09-smoke.mjs` | `agent: false` + res-error hardening (test-only) |
| `server/tests/stage09-smoke.mjs` | Fixed URL resolution to retain `/api/v1` (test-only) |

---

## 11. Operational Note — Database Recovery

During Stage 14 development the local MariaDB datadir became corrupted:

- `uimms/defense_panel_members` InnoDB tablespace (space 2627) with corrupted page 0
- Crashed Aria system tables (`mysql.roles_mapping`, `db`, `columns_priv`, `proxies_priv`, `time_zone`, `help_topic`) — fatal at startup
- `aria_chk --recover` was attempted but failed (`aria_sort_buffer_size` too small)

Resolution: replaced the datadir with a pristine copy (`C:\xampp\mysql\clean_data`), re-created the `uimms` database from migrations, and re-ran the seed. The broken datadir is preserved at `C:\xampp\mysql\data.broken`; the corrupted `defense_panel_members` files are backed up under `%TEMP%\opencode\db_backup_uimms_defense_corrupt` in case forensic recovery is ever required.

> The old datadir's `uimms` data (pre-corruption development data) was NOT migrated into the rebuilt database; the database is now seeded. Any data created before the corruption that is not recreated by the seed was not carried forward.

---

## 12. Known Limitations

- **Percentage / totals without `maxScore`** — when a session has no `maxScore`, score range is only bounded by 0 and `totalMaximumScore`/`percentage` are returned as `null`; a configured maximum is required for a meaningful percentage
- **Final grade aggregation** — defense scores do not feed any final grade; no `FinalResult` or `GradeConfiguration` side effects
- **DEFENSE evaluation type** — `EvaluationType.DEFENSE` remains separate from defense sessions; Stage 13 blocks its creation and Stage 14 does not bridge it
- **Panel membership eligibility** — limited to active HOD/academic-supervisor profiles; other staff roles are rejected
- **Rate limiting** — suites run against a server started with relaxed `RATE_LIMIT_LOGIN_MAX`/`RATE_LIMIT_API_MAX` to allow back-to-back regression runs; production limits remain `20` logins / `600` API requests per 15 minutes

---

## 13. Unresolved University Policy Decisions

The following decisions are **NOT implemented** in Stage 14 and require confirmation before implementation:

| Item | Status |
|------|--------|
| **Final grade aggregation** | NOT implemented. Defense scores are recorded but not aggregated into a final grade. |
| **Grade weighting** (e.g. 40% company / 20% academic / 40% defense) | NOT implemented. `GradeConfiguration` model exists but is unused. |
| **Final result approval workflow** | NOT implemented. Belongs to a later stage. |
| **Universal `maxScore` default** | Every session in this stage was exercised with explicit `maxScore = 100`. Whether a global default maximum should apply when unset is unconfirmed. |
| **Marker / panel role model** | Panel roles are informational (`CHAIR`/`MEMBER`); no weight or authority difference is enforced. |
| **Defense date / student match rule** | "Placement belongs to this session" is scoped by department only; whether a session should be restricted to a specific placement list at scheduling time is unconfirmed. |
| **Frontend / React pages** | NOT implemented. Backend/API only. |
| **Notification triggers** (email, in-app) | NOT implemented. `Notification` model exists but is unused in Stage 14. |
| **Re-opening completed sessions** | After `COMPLETED`, all edits are locked; whether coordinators may reopen or record late scores is unconfirmed. |