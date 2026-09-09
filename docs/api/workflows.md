# UIMMS API Workflows

Stage 05 — API Specification & Contract Design.

This document defines controlled state transitions. Clients cannot arbitrarily change status;
every transition is authorization-controlled, writes a `PlacementStatusHistory` where relevant,
and is auditable.

## 1. Placement Request Workflow (`PlacementRequestStatus`)

Enum: `DRAFT, SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED, CANCELLED`.

| From | To | Actor | Notes |
| ---- | -- | ----- | ----- |
| DRAFT | SUBMITTED | STUDENT (own request) | Student submits request |
| SUBMITTED | UNDER_REVIEW | COORDINATOR | Coordinator picks up for review |
| UNDER_REVIEW | APPROVED | COORDINATOR | Approval may feed a Placement creation (see §3) |
| UNDER_REVIEW | REJECTED | COORDINATOR | Sets `rejectionReason` |
| DRAFT/SUBMITTED | CANCELLED | STUDENT (own) / COORDINATOR | Withdraw |

- A student can have multiple historical requests; rejected requests are **never deleted**.
- Clients cannot set `status` directly; dedicated workflow endpoints/actions are used.

## 2. Placement Status Workflow (`POST /placements/:id/status`)

`Placement.status` enum: `DRAFT, REQUESTED, UNDER_REVIEW, APPROVED, LETTER_GENERATED,
COMPANY_ACCEPTED, ACTIVE, COMPLETED, REJECTED, CANCELLED, TRANSFERRED, WITHDRAWN, FAILED`.

Allowed transitions (authorization-controlled):

| From | To | Actor |
| ---- | -- | ----- |
| DRAFT | REQUESTED | COORDINATOR (from a request), or via placement request approval |
| REQUESTED | UNDER_REVIEW | COORDINATOR |
| UNDER_REVIEW | APPROVED | COORDINATOR |
| APPROVED | LETTER_GENERATED | COORDINATOR (after support letter generation) |
| LETTER_GENERATED | COMPANY_ACCEPTED | COORDINATOR / COMPANY_SUPERVISOR (accepted placement) |
| COMPANY_ACCEPTED | ACTIVE | COORDINATOR |
| ACTIVE | COMPLETED | COORDINATOR (sets `completedAt`) |
| * | REJECTED | COORDINATOR |
| * | CANCELLED | COORDINATOR / STUDENT (own) |
| ACTIVE | TRANSFERRED | COORDINATOR |
| REQUESTED/UNDER_REVIEW | WITHDRAWN | STUDENT (own) |
| ACTIVE | FAILED | COORDINATOR |

**Request body:**

```json
{
  "status": "COMPANY_ACCEPTED",
  "reason": "Company accepted the placement"
}
```

- Valid transitions are enforced server-side (whitelist matrix); illegal ones → `422`.
- Every change appends a `PlacementStatusHistory` row (fromStatus, toStatus, changedByUserId,
  reason, changedAt) inside the same transaction.
- Written via Prisma **transaction**: update placement + insert history atomically.

## 3. Placement Request → Placement

Approving a `PlacementRequest` (`STUDENT_FOUND`) may create a `Placement`:
- Copies student, organization (selected), department, academic year, dates.
- Sets `placementSource = STUDENT_FOUND`, `opportunityId = null`.
- Must run in a transaction (create placement + set request status + status history).

## 4. Company Acceptance

`POST /placements/:id/company-acceptance`

- **Actor:** COMPANY_SUPERVISOR (responsible for the placement) or COORDINATOR.
- Records acceptance date, company supervisor, start date, optional supporting document.
- Updates placement → `COMPANY_ACCEPTED` (+ sets start date / any acceptance metadata),
  writes status history, creates/links an `ACCEPTANCE_LETTER` document.
- Transactional: acceptance + placement state change + history.
- Traceable: bounded to the placement and actor; audit log written.

## 5. Support Letter Generation (`POST /placements/:id/support-letter`)

- **Actor:** COORDINATOR, HOD.
- Requires placement in an allowed status (e.g. `APPROVED` / `LETTER_GENERATED`).
- Creates a `SupportLetter` (unique `letterNumber`, unique `qrToken`, `issueDate`,
  `generatedByUserId`, `status = GENERATED`) and a supporting `Document` of type `SUPPORT_LETTER`.
- If a support letter already exists for the placement, return `409 CONFLICT`. **Regeneration**
  is not defined in this stage; if required later, it must be an explicit,
  audited action that preserves history (ADR-API-08).
- Transactional: placement status + support letter + document + history.
- QR generation itself is deferred (this stage defines the contract only).

## 6. Academic Supervisor Assignment / Reassignment

`SupervisorAssignment.status`: `PROPOSED, APPROVED, REJECTED, CANCELLED`. Because the Stage 04
change removed the unique placement constraint, **multiple assignment records per placement**
are allowed and preserve assignment history.

### Propose: `POST /supervisor-assignments` (or `POST /placements/:id/supervisor-reassignment`)

- **Actor:** COORDINATOR (proposal).
- Creates `SupervisorAssignment` with status `PROPOSED`, `assignedByUserId=coordinator`.
- Proposal is recorded; does not become active until HOD approval.

### Review/Approve: `PATCH /supervisor-assignments/:id`

- **Actor:** HOD.
- Accepts `status` and sets `approvedByUserId`, `approvedAt`.
- `APPROVED` → assignment is active.
- `REJECTED` → proposal rejected (historical).
- `CANCELLED` → assignment cancelled (historical).

### Reassignment

`POST /placements/:id/supervisor-reassignment`
- Coordinator proposes a new academic supervisor for the placement.
- The **old** assignment is set to `CANCELLED` (historical, not deleted).
- The **new** assignment is created as `PROPOSED`.
- The new assignment becomes active only after HOD approval.
- Application identifies the "current" assignment by latest `APPROVED` row for the placement.

## 7. Evaluation Workflow (`EvaluationStatus`)

Enum: `DRAFT, SUBMITTED, REVIEWED, PUBLISHED`.

- Company/academic evaluation is created as `DRAFT`, then `SUBMITTED` when the evaluator
  submits scores/comments (with `submittedAt`).
- `REVIEWED` / `PUBLISHED` are administrative states (COORDINATOR/advisor) — exact usage
  pending final rules; do not over-constrain.
- Submission is transactional (evaluation + scores + audit). Duplicate criterion scores
  are prevented by the DB unique `(evaluationId, criterionId)` and mapped to `409`.

## 8. Final Result / Grade Approval

`FinalResultStatus`: `DRAFT, CALCULATED, APPROVED, PUBLISHED`.

- Generation: computed from company/academic/defense component scores reading the **active**
  `GradeConfiguration` (weights configurable; the 40/20/40 seed is a placeholder, never
  hard-coded). Creates/updates `FinalResult` as `CALCULATED`.
- Approval workflow (proposed, `NEEDS UNIVERSITY CONFIRMATION`):
  1. Academic review/approval (`APPROVED` by advisor → sets `approvedByAdvisorId`, `advisorApprovedAt`).
  2. HOD approval (`approvedByHodId`, `hodApprovedAt`).
- **Do not** invent additional approval authorities. The final authority and the exact
  formula remain `NEEDS UNIVERSITY CONFIRMATION`; the API exposes the configurable
  `GradeConfiguration` and the approval fields already present in the schema.
- Transactional: final result + audit history.

## 9. Grade Configuration

- Managed via `POST/PATCH /grade-configurations` by COORDINATOR, HOD only.
- Fields: `name`, `companyWeight`, `academicWeight`, `defenseWeight`, `minimumPassScore`,
  `isActive`, `effectiveFrom`, `effectiveTo`.
- `isActive` identifies the active configuration; exactly one active configuration is
  recommended (enforced at service level, not DB).
- New configurations allow future grading-policy changes without code changes.

## 10. Document Status Changes

`DocumentStatus`: `UPLOADED, PENDING_REVIEW, VERIFIED, REJECTED`.

- Upload → `UPLOADED` (or `PENDING_REVIEW` depending on type).
- Verification by COORDINATOR/HOD sets `verifiedByUserId`, `verifiedAt`, status `VERIFIED`.
- Rejection sets `rejectionReason`, status `REJECTED`.
- These are transactional where a status change affects the placement or other records.
