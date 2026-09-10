# Stage 10 — Company Acceptance & Placement Activation

Implementation record for UIMMS Stage 10. Backend/API only; no React feature pages.

## Objective

Model the real-world company acceptance lifecycle after the support letter is issued:

1. Student submits a placement request; the coordinator reviews and approves it.
2. Stage 09 creates the `Placement` and `SupportLetter`.
3. The student approaches the organization with the university support letter.
4. The organization / company supervisor provides acceptance information.
5. The coordinator verifies the acceptance.
6. The placement becomes officially `ACTIVE`.

A university support letter is **not** treated as proof of company acceptance. The two are distinct events. Stage 10 adds no unrelated modules (no dashboards, no notifications redesign, no academic supervisor, logbook, attendance, or evaluation workflows).

## Existing schema used (no Prisma changes)

The existing schema already supported the workflow, so **no Prisma schema changes or migrations were made** (per Stage 10 §22, schema blockers do not exist here).

| Concept | Existing model / field used |
| --- | --- |
| Placement | `Placement` (`status`, `approvedAt`, relations to student/organization/supervisor/academic year/department) |
| Support letter | `SupportLetter` (Stage 09) — untouched, historical |
| Acceptance record | `Document` with `type: ACCEPTANCE_LETTER` (existing `DocumentType` enum) |
| Acceptance workflow state | `Document.status` (`UPLOADED`, `PENDING_REVIEW`, `VERIFIED`, `REJECTED`) |
| Acceptance date / document | `Document.uploadedAt`, `verifiedAt`, `fileName`, `filePath`, `mimeType`, `fileSize` |
| Verifying coordinator | `Document.verifiedByUserId` |
| Rejection reason | `Document.rejectionReason` |
| Placement advancement | `PlacementStatus` enum values already present: `COMPANY_ACCEPTED`, `ACTIVE` |
| History | `PlacementStatusHistory` (`fromStatus`, `toStatus`, `changedByUserId`, `reason`) |
| Audit | `AuditLog` via `services/auditService.js` |

Acceptance is deliberately **not** modeled as a new `CompanyAcceptance` table: the Stage 10 spec requires using the existing schema where it already supports acceptance data, and the existing `Document` design already stores all required acceptance fields. Document rows are never physically deleted during the workflow (resubmission updates the existing row and preserves rejection history), keeping records traceable.

## Acceptance workflow implemented

Conceptual flow enforced by the service layer:

```
LETTER_GENERATED  → (student/supervisor submit)  UPLOADED   [SUBMITTED]
                       ↓ coordinator review      PENDING_REVIEW [UNDER_REVIEW]
                       ↓ coordinator verify      VERIFIED   [ACCEPTED]
Placement →  COMPANY_ACCEPTED  →  (coordinator activate)  →  ACTIVE

Rejection path:
  UPLOADED/PENDING_REVIEW  →  coordinator reject  →  REJECTED (reason recorded)
  REJECTED  →  student/supervisor resubmit  →  UPLOADED (rejection reason cleared, new review cycle)
```

Every transition is validated server-side; no arbitrary status patch is exposed.

## Placement activation workflow

`ACTIVE` is only reachable through the acceptance/verification workflow and only by a COORDINATOR:

1. Acceptance document must be `VERIFIED` (`verifyAcceptance`).
2. `POST /placements/:id/acceptance/activate` requires:
   - caller has role `COORDINATOR` (route + service defense-in-depth),
   - placement is in `COMPANY_ACCEPTED` status,
   - latest acceptance document is `VERIFIED`.
3. In one transaction: `Placement.status -> ACTIVE` and a `PlacementStatusHistory` row (`COMPANY_ACCEPTED -> ACTIVE`) is created, then an audit event is written.

Activation is not possible from `DRAFT`/`APPROVED`/`LETTER_GENERATED` (422), cannot be repeated (422), and is denied to STUDENT / COMPANY_SUPERVISOR / HOD (403). `COMPANY_ACCEPTED`/`ACTIVE` transitions and `PlacementStatusHistory` rows only come from the acceptance flow, preserving full prior history.

## API endpoints added

All under `/api/v1`, following Stage 07 conventions (authenticate → authorize → validate). Two routers are exported from `routes/v1/acceptanceRoutes.js`:

- `acceptanceListRouter` mounted at `/api/v1/placements/acceptance-submissions`
- `acceptancePlacementRouter` mounted at `/api/v1/placements/:id/acceptance`

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| GET | `/placements/acceptance-submissions` | COORDINATOR | List acceptance documents; filters `status`, `placementStatus`, `organizationId`, `studentId`; pagination; allowlisted sort (`createdAt`, `status`, `uploadedAt`) |
| GET | `/placements/:id/acceptance/status` | AUTHENTICATED (placement-scoped) | Lightweight status: `placementStatus`, `acceptanceStatus`, `canSubmit` |
| GET | `/placements/:id/acceptance` | AUTHENTICATED (placement-scoped) | Student/co-supervisor/coordinator view of own authorized placement acceptance |
| GET | `/placements/:id/acceptance/detail` | COORDINATOR | Full detail (placement + organization + supervisor + acceptance) |
| POST | `/placements/:id/acceptance` | STUDENT (owner), COMPANY_SUPERVISOR (own org) | Submit acceptance; requires placement in `LETTER_GENERATED`; duplicate non-rejected submission → 409 |
| POST | `/placements/:id/acceptance/resubmit` | STUDENT (owner), COMPANY_SUPERVISOR (own org) | After REJECTED only; re-opens submission |
| POST | `/placements/:id/acceptance/review` | COORDINATOR | `UPLOADED` → `PENDING_REVIEW`; empty strict body |
| POST | `/placements/:id/acceptance/verify` | COORDINATOR | Transaction: document → `VERIFIED` + placement → `COMPANY_ACCEPTED` + `PlacementStatusHistory`; requires `PENDING_REVIEW` |
| POST | `/placements/:id/acceptance/reject` | COORDINATOR | `rejectionReason` (required) recorded; document → `REJECTED` |
| POST | `/placements/:id/acceptance/activate` | COORDINATOR (only) | `COMPANY_ACCEPTED` → `ACTIVE`; see activation workflow |

## Authorization matrix

| Action | STUDENT | COMPANY_SUPERVISOR | COORDINATOR | HOD |
| --- | --- | --- | --- | --- |
| View own acceptance | ✅ (own placement) | ✅ (own organization scope) | ✅ | ✅ (manager read) |
| List submissions | ❌ | ❌ | ✅ | ❌ |
| View detail | ❌ | ❌ | ✅ | ❌ |
| Submit / resubmit | ✅ (own) | ✅ (own org placements) | ❌ (not enrollable as submitter) | ❌ |
| Review | ❌ | ❌ | ✅ | ❌ |
| Verify | ❌ | ❌ | ✅ | ❌ |
| Reject | ❌ | ❌ | ✅ | ❌ |
| Activate placement | ❌ | ❌ | ✅ | ❌ (Stage 05/07 matrix does not grant activation) |

Company supervisors are scoped to placements whose `Placement.organizationId` matches their `CompanySupervisorProfile.organizationId` (Stage 07/08 scope preserved). Students are scoped to `Placement.studentId` (via their StudentProfile). Out-of-scope resources return 404 (`NOT_FOUND`) to avoid existence leaks.

No new permissions were added to the Stage 05 permission registry; roles are enforced directly.

## Validation rules

Strict Zod schemas (`.strict()` rejects unknown fields) in `validators/acceptanceValidators.js`:

- `placementIdParamsSchema` — `id` must be a valid UUID.
- `submitAcceptanceSchema` / `resubmitAcceptanceSchema` — `fileName` (1–255), `mimeType` (1–100), optional `fileSize` (int ≥ 0), optional `filePath` (≤ 500).
- `rejectAcceptanceSchema` — `rejectionReason` required, ≤ 2000 chars.
- `emptyBodySchema` — review/verify/activate accept no body.
- `listAcceptancesQuerySchema` — `status` in `DocumentStatus`; `placementStatus` in `PlacementStatus`; `organizationId`/`studentId` UUID; `page`/`limit` bounded; `sortBy` allowlist.

Service-level checks: placement exists; user authorized; placement is in a valid state for the action; acceptance not already finalized; duplicate non-rejected submission rejected (409); required reason present; verification by unauthorized class rejected. Dates are not part of the acceptance payload (there is no date field in the existing Document schema; existing placement `startDate`/`expectedEndDate` are unchanged and no duration is hard-coded).

## Document handling

- Acceptance uses the **existing** document model (`Document.type = ACCEPTANCE_LETTER`) — no second file-storage system was created.
- Upload metadata goes through the Stage 07 document/file conventions; no filesystem path is stored from user input beyond the existing optional `filePath` (validated ≤ 500, defaulted to `pending-upload`), and nothing is exposed to clients in a way that reveals storage paths.
- Unauthorized users cannot view/download acceptance documents (token + role + placement scope required; unauthenticated → 401; out-of-scope → 404).
- Rejected documents are never silently deleted; resubmission updates the same row and preserves the prior validation/rejection history and audit trail.

## Security / IDOR protection

- Student A cannot read/submit for Student B's placement (404 hid).
- Students cannot verify or activate (403).
- Company supervisors cannot verify/activate or access other organizations (403 / 404 by scope).
- HOD cannot use coordinator-only endpoints (403) — verified by test.
- Fake placement IDs return 404 without leaking existence.
- Unauthenticated access to acceptance data → 401.
- Scope isolation, token/session authentication, and existing error envelope are preserved from Stage 07.

## Audit events

Added to `AuditAction` in `services/auditService.js` (used via `writeAuditLog`):

- `ACCEPTANCE_SUBMITTED` (document)
- `ACCEPTANCE_RESUBMITTED` (document)
- `ACCEPTANCE_REVIEWED` (document)
- `ACCEPTANCE_VERIFIED` (document)
- `ACCEPTANCE_REJECTED` (document)
- `PLACEMENT_ACTIVATED` (defined; activation is additionally logged as `PLACEMENT_STATUS_CHANGE` on the Placement entity)

`verifyAcceptance` writes both `ACCEPTANCE_VERIFIED` (Document) and `PLACEMENT_STATUS_CHANGE` (Placement → COMPANY_ACCEPTED). `activatePlacement` writes `PLACEMENT_STATUS_CHANGE` (Placement → ACTIVE). No passwords, raw tokens, or secrets are logged.

## Transactions / concurrency

- `verifyAcceptance` runs in a single `prisma.$transaction`: document → VERIFIED, placement → COMPANY_ACCEPTED, `PlacementStatusHistory` insert. Two simultaneous verifications cannot double-advance: a re-run hits `status === VERIFIED` (422) because the document is only `VERIFIED` after commit, and idempotency checks run before each write.
- `activatePlacement` runs in a single transaction: placement → ACTIVE + `PlacementStatusHistory` insert; the pre-check requires `COMPANY_ACCEPTED`, and duplicate activation returns 422.
- Both workflows record previous history and never overwrite existing `PlacementStatusHistory` rows.

## State transitions

Existing `PlacementStatus` transitions are enforced only through this workflow (in addition to Stage 09 transitions):

```
LETTER_GENERATED --verify--> COMPANY_ACCEPTED  (via acceptance verification)
COMPANY_ACCEPTED --activate--> ACTIVE          (coordinator only)
```

`Document.status` transitions: `UPLOADED → PENDING_REVIEW → VERIFIED`, with `REJECTED` as a terminal-but-resubmittable state (`REJECTED → UPLOADED` via resubmit). No silent transitions.

## Tests executed

Integration/smoke harness against the live server: `server/tests/stage10-smoke.mjs` (Node built-in `http` only, no framework).

- Disposable users (coordinator, HOD, three students, company supervisor), org, academic year, department, two LETTER_GENERATED placements via the full Stage 09 flow, plus a third placement for the HOD denial test.
- Covers Stage 10 §20 categories A–H: authentication, student authorization, company-supervisor scope, acceptance submission (valid/invalid state/missing data/duplicate/wrong student), coordinator review (list, detail, review, verify, reject-with-reason, reject-without-reason), activation (success, invalid transition, duplicate, status history), security/IDOR (fake ID, unauthenticated, HOD denial), regression (organization list, supervisor list, placement list, support letter retrieval).
- Cleanup deletes documents, letters, status history, placements, placement requests, company-supervisor profiles, organizations, student profiles, role assignments, and users.

**Result: 66 passed, 0 failed**, DB clean afterward.

## Regression results

- **Stage 08**: covered implicitly — organization list, company-supervisor list flows still pass in Stage 10 H-regression plus the full placement-request → placement path used to seed placements.
- **Stage 09**: the committed `tests/stage09-smoke.mjs` fails with `NOT_FOUND Route not found` on **every** request. This is a **pre-existing test defect, not a Stage 10 regression**: its HTTP helper builds `new URL(path, BASE)` which drops the `/api/v1` prefix for leading-slash paths. Confirmed by running a patched copy of the untouched test (only the URL-constructor line changed): **52 passed, 0 failed** with the exact same server code. The Stage 09 file itself was not modified (Stage 10 must not rewrite previous stages).

## Build/type checks

| Command | Result |
| --- | --- |
| `node --check` on all `src/**/*.js` | PASS |
| `npx prisma validate` | PASS (schema valid) |
| `npx prisma generate` | PASS (Prisma Client regenerated) |
| Server startup + route registration | PASS (listens on :5000) |
| Stage 10 live endpoint smoke | PASS (66/66) |

No TypeScript compile step exists in the repo (ESM JavaScript + Zod); the equivalent syntax/startup checks above pass.

## Files created

- `server/src/services/acceptanceService.js`
- `server/src/controllers/acceptanceController.js`
- `server/src/validators/acceptanceValidators.js`
- `server/src/routes/v1/acceptanceRoutes.js`
- `server/tests/stage10-smoke.mjs`
- `docs/implementation/stage-10.md`

## Files modified

- `server/src/routes/v1/index.js` — mounted `acceptanceListRouter` (before `/placements/:id` routes) and `acceptancePlacementRouter`.
- `server/src/services/auditService.js` — extended `AuditAction` with acceptance events.

## Known limitations

- Web/React acceptance UI intentionally not implemented (Stage 10 is backend/API only; no frontend change was needed to keep Stage 08/09 flows working).
- The existing `Document` model stores acceptance metadata but has no dedicated `acceptanceDate`/`startDate`/`endDate` fields; internship dates remain on `Placement` and are unchanged. No duration is hard-coded.
- The acceptance workflow state lives on `Document.status`; there is deliberately no separate "acceptance status vs verification status" field (existing-design constraint, documented as a non-blocker).
- The committed `tests/stage09-smoke.mjs` has a pre-existing URL-construction bug (details above); the underlying Stage 09 API is verified green via the patched copy and the Stage 10 seed path.

## Deferred decisions

- Company supervisor self-submission was implemented for authorized placements (per Stage 10 §6 "where supported"); a future stage may restrict submission to students only.
- Notifications beyond what is strictly required for acceptance (e.g., notify coordinator on submission) were not implemented.
- A dedicated `CompanyAcceptance` entity (separating acceptance metadata/status from the document) would be a future schema-evolution option if the product later requires per-status verification timestamps independent of the document.