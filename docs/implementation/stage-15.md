# Stage 15 — Final Grade Aggregation & Final Results

Status: **COMPLETE** (calculation layer) with documented `STOP` items (approval authority).

## 1. Objective

Backend/API for final internship grade aggregation and final-result management using the
existing Prisma schema, existing evaluation/defense data, the existing role/security
architecture, and existing workflow conventions — without inventing any university grading policy.

## 2. Existing schema inspected

- `FinalResult` (`final_results`) — 1:1 per `Placement` (`placementId @unique`); component fields
  `companyScore`/`academicScore`/`defenseScore` (`Float?`); `finalScore Float?`; `grade String?(10)`;
  status `DRAFT | CALCULATED | APPROVED | PUBLISHED`; `calculatedAt`; two-level approval fields
  (`approvedByAdvisorId`/`advisorApprovedAt`, `approvedByHodId`/`hodApprovedAt`).
- `GradeConfiguration` — configurable `companyWeight` (default 0.4), `academicWeight` (default 0.2),
  `defenseWeight` (default 0.4), `minimumPassScore` (default 60.0), `isActive`,
  `effectiveFrom`/`effectiveTo`. **No letter-grade boundary fields exist anywhere.**
- Inputs: `Evaluations`/`EvaluationTemplate`/`EvaluationCriterion`/`EvaluationScore` (Stage 13),
  `DefenseSession`/`DefensePanelMember`/`DefenseScore` (Stage 14), `Placement`,
  `SupervisorAssignment`, `HodProfile`, `UserRole`, `AuditLog`.

No schema changes required.

## 3. Final-result workflow

The existing trail `DRAFT → CALCULATED → APPROVED → PUBLISHED` is used.

| State | Reached by |
|---|---|
| `DRAFT` | default |
| `CALCULATED` | `POST /placements/:id/final-result/calculate` (or recalc of an unapproved result) |
| `APPROVED` | **NOT implemented — STOP (approval authority unresolved)** |
| `PUBLISHED` | **NOT implemented — STOP (approval authority unresolved)** |

Reason: the "advisor" actor is not defined in schema/roles and project docs mark final-result
approval authority as `NEEDS UNIVERSITY CONFIRMATION` (see §18).

## 4. GradeConfiguration behavior

- The server resolves the authoritative active configuration **from the database**, never the
  client: `isActive = true` AND `effectiveFrom <= now` AND (`effectiveTo IS NULL OR >= now`),
  latest `createdAt` wins. No active config → `422`.
- Config-integrity validation (implementation detail, NOT policy): weights finite, within `[0,1]`,
  and summing to `1.0` (±1e-9) so the formula yields a percentage scale (matches schema defaults
  0.4+0.2+0.4). Violation → `422`.
- The seed config (0.4/0.2/0.4 → 2026-06-30) is **placeholder data, not policy**. The test creates
  its own config (0.5/0.3/0.2) to prove the formula is configuration-driven.
- `minimumPassScore` is surfaced read-only; no pass/fail value is stored (`FinalResult` has no such
  field and pass semantics are a university decision).

## 5. Evaluation inputs

- Uses Stage 13 "published/reviewed state semantics": eligible statuses `REVIEWED` and `PUBLISHED`;
  `PUBLISHED` preferred, then latest `createdAt`. `DRAFT`/`SUBMITTED` are never included.
- Component percentage = `evaluation.totalScore / template.totalPoints × 100` (server-persisted
  totals; invalid/missing total or denominator → `422`).
- Evaluator identity is never client-controlled; academic component respects the approved
  `SupervisorAssignment` scope for reads.

## 6. Defense inputs

- Existing Stage 14 persisted `DefenseScore` rows (no invented `DEFENSE` evaluation bridge).
  `GradeConfiguration.defenseWeight` establishes the mapping in the schema.
- Only scores in `COMPLETED` sessions count. Missing completed defense with `defenseWeight > 0` → `422`.
- `DefenseSession.maxScore` is the authoritative ceiling; a completed session without it → `422`
  (never silently invented).
- Defense percentage = `Σ(score) / Σ(session.maxScore) × 100` (170/200 → 85.0).

## 7. Calculation formula actually implemented

```
companyScore  = round2( COMPANY.totalScore  / template.totalPoints × 100 )
academicScore = round2( ACADEMIC.totalScore / template.totalPoints × 100 )
defenseScore  = round2( Σ DefenseScore.score / Σ session.maxScore × 100 )
finalScore    = round2( companyScore×wC + academicScore×wA + defenseScore×wD )
grade         = null                       // no boundaries exist in schema/config
```

- `round2(v) = Math.round((v + Number.EPSILON)*100)/100` — deterministic round-half-up to 2 decimals.
  **Implementation detail, NOT a university grading rule.**
- Weights come exclusively from the active `GradeConfiguration`.
- Stored component scores ARE percentages (0–100). A component with weight `0` is optional
  (contributes 0); `> 0` means required — following the configuration.

## 8. Authorization matrix

| Action | Student | Company Sup. | Academic Sup. | HOD | Coordinator |
|---|---|---|---|---|---|
| Calculate | 403 | 403 | 403 | own dept only (403 cross-dept) | ✔ |
| Read result | own (404 cross-student) | 404 (none) | approved-assignment placements (404 others) | own dept (404 cross-dept) | all |
| Read config | 403 | 403 | 403 | 200 | 200 |
| Approve/reject | — | — | — | — | — (no endpoint) |

Roles are re-derived server-side. Reads out of scope → 404 (no existence leak); management-rule
violations → 403.

## 9. HOD department security

- HOD department always resolved from `HodProfile.departmentId` server-side; compared with
  `placement.departmentId`. Cross-department calculate → 403, read → 404. Never trusts client
  `departmentId`. Tested both directions (A→A allowed, A→B denied, list scoping).

## 10. Recalculation behavior

- Recalculation is restricted to **unapproved** results (`DRAFT`/`CALCULATED`) and is audited as
  `FINAL_RESULT_RECALCULATED`.
- `APPROVED`/`PUBLISHED` results are **never silently overwritten** — `422`; the guard runs before
  any component work.
- Post-approval correction policy is an unresolved university decision (STOP, §18).
- No student-triggered recalculation (requires Coordinator or dept-scoped HOD).

## 11. Idempotency

- `FinalResult.placementId @unique`; persistence via `prisma.$transaction(upsert)` — repeated
  `POST …/calculate` never creates duplicates (verified: exactly one row after two calls).

## 12. Audit actions

New `AuditAction` constants following the existing naming convention:
`FINAL_RESULT_CALCULATED`, `FINAL_RESULT_RECALCULATED`.

The full calculation basis (component scores, final score, status, and the active
`GradeConfiguration` used — the weight snapshot) is recorded in `AuditLog.newValue`; prior values in
`oldValue` on recalc. No secrets logged.

## 13. API endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/final-results` | any authenticated | list (role-scoped; `status` filter, pagination) |
| GET | `/final-results/:id` | any authenticated | get one (404 out of scope) |
| GET | `/final-results/config` | COORDINATOR, HOD | active grade configuration |
| GET | `/placements/:id/final-result` | any authenticated | get result by placement |
| POST | `/placements/:id/final-result/calculate` | COORDINATOR, HOD | calculate/recalculate (unapproved only) |

All inputs validated with Zod (strict). `POST …/calculate` validates a **strict empty body** so any
client-supplied score/grade/weight/approver field is rejected as mass assignment.

## 14. Schema changes / migrations

- **None.** No Prisma schema change, no migration.

## 15. Tests

`server/tests/stage15-smoke.mjs` — **79/79 passed.** Covers: setup (placements, approved supervisor
assignments, published/unpublished evaluations, completed defense, fresh grade configuration);
auth (4); config-driven policy incl. no-40/20/40 and no-active-config (5); component validation
(unpublished evaluation rejected, missing defense rejected) (2); deterministic calculation with
exact formula values and full-marks boundary (14); mass assignment (6); read scoping (15); write
scope incl. absent approval/rejection routes (9); approved-overwrite guard (3); weight-integrity
validation (2); regression (6).

## 16. Regression results

| Suite | Result |
|---|---|
| Stage 15 | **79/79** |
| Stage 14 | **105/105** |
| Stage 13 | **112/112** |
| Stage 12 | **118/118** |
| Stage 11 | **81/81** |
| Stage 11 HOD security | **61/61** |
| Stage 10 | **66/66** |

Verification: `prisma validate` ✓, `prisma generate` ✓ (exit 0), server health 200,
`npm run verify` ✓ (`env OK`), `node --check` on all changed files ✓.

## 17. Known limitations

- `FinalResult` stores component score and final score only; the weight snapshot is persisted in the
  audit log rather than on the row, so a result's historical config is reconstructed from audit data.
- No letter grade, no pass/fail, no approval chain, no post-approval correction.
- The seeded default `GradeConfiguration` has expired effective dates (effectiveTo 2026-06-30); a
  calculation requires a currently in-effect active configuration. This is data, not code.

## 18. University policy decisions still required

- **Final-result approval authority** (STOP item 8): docs mark it `NEEDS UNIVERSITY CONFIRMATION`;
  no "advisor" role exists. → approval/rejection endpoints omitted.
- **Post-approval correction/recalculation policy** (STOP item 9).
- **Letter-grade boundaries** (STOP item 5): none exist in schema/config → `grade` stays `NULL`.
- **Pass/fail threshold semantics** for `minimumPassScore`.

## Policy separation

- **IMPLEMENTED POLICY:** weighted aggregation of the three configured components driven by an active
  `GradeConfiguration`; deterministic 2-decimal rounding (implementation detail); eligibility and
  status rules inherited from Stages 13/14; HOD department security; role-based authorization.
- **CONFIGURABLE POLICY (data, not code):** component weights and `minimumPassScore` in
  `grade_configurations`; which components are required (weight > 0).
- **UNRESOLVED UNIVERSITY POLICY:** approval authority, post-approval correction, letter-grade
  boundaries, final pass/fail interpretation.

## Files changed

- `server/src/services/finalResultService.js` (new)
- `server/src/controllers/finalResultController.js` (new)
- `server/src/validators/finalResultValidators.js` (new)
- `server/src/routes/v1/finalResultRoutes.js` (new)
- `server/src/routes/v1/index.js` (mount `finalResultRouter`, `placementFinalResultRouter`)
- `server/src/services/auditService.js` (`FINAL_RESULT_CALCULATED`, `FINAL_RESULT_RECALCULATED`)
- `server/tests/stage15-smoke.mjs` (new)