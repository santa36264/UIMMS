# UIMMS API Decision Records (ADR-API)

Stage 05 — API Specification & Contract Design.

Each ADR: **Context**, **Decision**, **Reason**, **Consequences**. Decisions are architectural
contract decisions for the API; implementation happens in a later stage.

---

## ADR-API-01: Standard Response Envelope

- **Context:** Every endpoint must return a consistent structure so clients have one contract.
- **Decision:** All responses use `{ success, message, data }`; collections also return
  `meta: { page, limit, total, totalPages }` (see [pagination.md](/docs/api/pagination.md)).
  Errors use `{ success: false, code, message, errors? }` (see [errors.md](/docs/api/errors.md)).
- **Reason:** Single parseable contract; consistent across all modules and future versions.
- **Consequences:** No endpoint returns a bare array/object; every response is wrapped.

## ADR-API-02: Authorization Scope Is Enforced Server-Side, Per-Role

- **Context:** Students own their records, company supervisors own their org placements,
  academic supervisors own assigned placements, coordinator/HOD manage.
- **Decision:** Every endpoint applies its documented authorization level plus ownership scope
  from the database. The frontend is never trusted; a student requesting another student's
  record returns `403/404`.
- **Reason:** Trusting the browser would be a security boundary violation
  (see [authorization.md](/docs/api/authorization.md), [ADR-ARCH-14](/docs/architecture-decisions.md)).
- **Consequences:** Query patterns translate to role-scoped `where` clauses; performance of
  these filters is covered by the Stage 04 indexes.

## ADR-API-03: JWT With Refresh-Token Strategy (Documented, Not Hard-Fixed)

- **Context:** Authentication is deferred, but the token architecture must be defined so
  Stage 06+ can implement it without inventing behavior.
- **Decision:** Access token (short TTL) + refresh token (longer TTL). The refresh-token
  resolution (stateless vs. server-side store/revocation) is left open; no business table is
  repurposed, and if a store is required it is an explicit schema addition later. Logout
  discards tokens; server-side revocation is optional support.
- **Reason:** Documenting the strategy prevents silent invention; the final storage mechanism
  is an implementation concern.
- **Consequences:** Clients refresh via `/auth/refresh` on 401; the contract is stable while
  storage can evolve.

## ADR-API-04: Controlled Status Transitions (No Client Arbitrary Status)

- **Context:** PlacementRequest, Placement, SupervisorAssignment, Evaluation, and FinalResult
  have state machines; clients must not jump arbitrarily.
- **Decision:** Dedicated workflow endpoints/actions enforce transition matrices
  (see [workflows.md](/docs/api/workflows.md)); every placement status change appends
  immutable `PlacementStatusHistory` and is auditable.
- **Reason:** Prevents invalid business states (e.g. a student setting `APPROVED`).
- **Consequences:** Valid transition tables are centralized; invalid transitions → `422`;
  concurrency is protected by transactions + unique constraints.

## ADR-API-05: Idempotency for Dangerous/Offline Endpoints

- **Context:** Offline activity sync, evaluation submission, status transitions, support-letter
  generation, and company acceptance could be double-submitted (retries, double-taps, reconnect).
- **Decision:** These endpoints are idempotent or duplicate-safe:
  - Offline activities: `clientGeneratedId` prevents duplicate inserts (reconnect-safe).
  - Support letter / final report / final result: unique placement bounds (→ `409`).
  - Evaluation submission: re-submitting the same evaluation is idempotent or returns the
    existing record; criterion duplicates → `409`.
  - Status transition: re-applying an identical transition is a controlled no-op/`409`.
- **Reason:** Network retries and offline queues are realistic; double state is harmful.
- **Consequences:** Each idempotency strategy is explicit in the endpoint contract and verified
  by implementation tests.

## ADR-API-06: Company Evaluation Supports Registered Account + Secure Token Access

- **Context:** The architecture previously considered a registered supervisor account and a
  passwordless magic-link/token evaluation mode.
- **Decision:** Both are defined in the contract (see company evaluations):
  1) registered `COMPANY_SUPERVISOR` authorized for their placements; and
  2) a secure passwordless token — time-limited, random, single-use, bound to the specific
  evaluation/placement. Token **delivery is not implemented** in this stage.
- **Reason:** Companies may want a lightweight external evaluation without account management.
- **Consequences:** The token contract (expiry, single-use, binding, non-credential) is
  validated later; never exposes credentials.

## ADR-API-07: Pagination, Filtering, and Sorting Conventions

- **Context:** Collections must be bounded and filterable without ad-hoc per-endpoint rules.
- **Decision:** `page` (default 1), `limit` (default 20, max 100); filters use the documented
  query params; sorting uses a per-endpoint allowlist mapped to Prisma `orderBy` (never raw
  user strings).
- **Reason:** Avoids unbounded responses and SQL ordering attacks
  (see [pagination.md](/docs/api/pagination.md)).
- **Consequences:** All list endpoints implement the same convention; unknown sort fields → `422`.

## ADR-API-08: No Silent Support-Letter Regeneration

- **Context:** A placement has one support letter (`SupportLetter.placementId` unique).
- **Decision:** Generation returns `409` if a letter already exists. Regeneration is **not**
  added by default; if eventually required it must be an explicit, audited action that
  preserves the old letter (historical), never a destructive overwrite.
- **Reason:** A re-lettered official document affects authenticity/verification; don't invent
  a flow the requirements don't define.
- **Consequences:** Duplicate letter attempts are controlled; regeneration requires a later,
  deliberate decision.

## ADR-API-09: Public Verification Uses the Opaque `qrToken` Identifier

- **Context:** `SupportLetter` has both a human serial `letterNumber` and an opaque unique
  `qrToken`.
- **Decision:** The public verification endpoint is bound to the **opaque verification
  identifier** (`qrToken` embedded in the QR, treated as a secret/credential-like token),
  not the `letterNumber`. Response reveals only safe verification information
  (valid flag + letter/placement metadata), never PII, internal notes, or credentials.
- **Reason:** `letterNumber` is guessable/sequential; the QR token is unique, random, and
  appropriate for public self-verification. Avoids inventing a duplicate identifier
  (ADR-ARCH-13).
- **Consequences:** The endpoint is rate-limited; `qrToken` is never echoed or logged.

## ADR-API-10: Workload Limits Are Configurable, Not Hard-Coded

- **Context:** Supervisor workload limits (e.g. 3 or 4 students) are often assumed.
- **Decision:** Workload is **computed from actual assignments** (count of `APPROVED`
  assignments per supervisor/academic-year) via assignment filters, dashboards, and analytics.
  Any future limit is read from configuration (`CONFIGURABLE`), pending university confirmation —
  never a hard-coded constant in API logic.
- **Reason:** The spec explicitly forbids hard-coding 3/4/5 as a universal rule.
- **Consequences:** Dashboards/analytics expose computed workload; enforcing a limit (if ever
  confirmed) is a config-driven service rule, not a database/API constant.

---

## Cross-Reference

- Database constraints referenced by the API: Stage 04 unique constraints
  (`evaluation_scores(evaluationId,criterionId)`, `weekly_reports(placementId,weekNumber)`,
  `attendance_records(placementId,attendanceDate)`, `support_letters.placementId`, etc.) map to
  `409` responses.
- Architecture decisions (ADR-ARCH-01..14) in [docs/architecture-decisions.md](/docs/architecture-decisions.md).
- Database decisions (ADR-0004..0018, ADR-DB-01..04) in [docs/database-decisions.md](/docs/database-decisions.md).