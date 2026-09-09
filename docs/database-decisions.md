# UIMMS Database Decisions (ADR)

Stage 02 — Database Architecture & Core Data Model decision log.

Decision status convention: **Accepted** / **Proposed** / **Needs university confirmation**.

---

## ADR-0004: One University Only

- **Decision:** UIMMS models a single university. There is no tenant/university entity.
- **Context:** Scope explicitly limits the system to one university's internship program.
  Students from other universities interning at the same company are out of scope.
- **Consequences:** No `University` table; all academic structures (departments, academic years)
  are global to the university. Adding multi-university support later would require a migration.

## ADR-0005: Organization Is Persistent Across Academic Years

- **Decision:** `Organization` is a single persistent record with `isActive`/`isVerified`.
- **Context:** Case 10 — two departments send students to the same organization; never duplicate
  "ABD Software 2024 / 2025 / 2026".
- **Consequences:** A company has one `organizations` row; placements link to it across years.

## ADR-0006: Company Supervisors Are Persistent and Serve Many Students

- **Decision:** `CompanySupervisorProfile` belongs to a `User` and an `Organization`, not to a
  placement or year. One organization may have many supervisors (one `isPrimary`).
- **Context:** Case 3 (same supervisor across 2024/2025/2026) and Case 7 (multiple supervisors).
- **Consequences:** A supervisor who leaves has `isActive = false`; historical placements and
  evaluations remain intact. `Placement.companySupervisorId` is an optional direct reference
  only for the supervisor responsible for that particular placement.

## ADR-0007: Historical Records Are Never Destructively Deleted

- **Decision:** Rejected placement requests, previous status transitions, previous supervisor
  assignments, past evaluations, and completed placements are preserved.
- **Context:** Cases 4, 5, 6, 8, 9. Manual destructive deletion of internship history is prohibited.
- **Consequences:** `PlacementStatusHistory` records every status change; rejected requests stay
  in `PlacementRequest`; `SET NULL`/`RESTRICT` referential actions protect history.

## ADR-0008: Placement Is the Central Internship Record

- **Decision:** Every student/year internship is one row in `Placement`
  (student + organization + academic year + department, with optional semester).
- **Context:** Student A → ABD 2025, Student B → ABD 2025, Student C → ABD 2026 are separate placements.
- **Consequences:** All lower records (logbook, attendance, documents, evaluations, results)
  reference `Placement`, giving a clean hub for the lifecycle.

## ADR-0009: Student-Found Organizations Are Supported

- **Decision:** `Placement.source` uses `PlacementSource` (`OPPORTUNITY` | `STUDENT_FOUND`), and
  `PlacementRequest` models the student-request workflow.
- **Context:** A student may search for their own company; rejected requests must stay historical.
- **Consequences:** The system no longer assumes every internship comes from a published slot.

## ADR-0010: Published Internship Opportunities Are Supported

- **Decision:** `InternshipOpportunity` is a separate model from `Organization`.
- **Context:** "Software Development Internship" is an opportunity; "ABD Software" is the organization.
- **Consequences:** Opportunities are nullable-targeted to a department and carry slot counts;
  placements may optionally link back to the opportunity that produced them.

## ADR-0011: Academic Supervisor Assignment Requires Coordinator Proposal + HOD Approval

- **Decision:** `SupervisorAssignment` records `assignedByUserId` (coordinator) and
  `approvedByUserId` (HOD) with `PROPOSED → APPROVED/REJECTED`.
- **Context:** The assignment process is specified as Coordinator proposes, HOD reviews/approves.
- **Consequences:** Assignment factors (specialization, workload, department) are data, not
  hard-coded logic; workload limits remain configurable.

## ADR-0012: Internship Duration Is Not Globally Hard-Coded

- **Decision:** `Placement` stores `startDate`, `expectedEndDate`, `actualEndDate` per record.
- **Context:** Internship duration varies by program/department (NEEDS UNIVERSITY CONFIRMATION).
- **Consequences:** No duration constant anywhere; program-specific rules, once confirmed, live
  in configuration tables.

## ADR-0013: Final Grading Weights Are Configurable

- **Decision:** `GradeConfiguration` holds `companyWeight`, `academicWeight`, `defenseWeight`,
  `minimumPassScore`, with `effectiveFrom/To`, isolable via `isActive`.
- **Context:** Official weights are not confirmed (NEEDS UNIVERSITY CONFIRMATION). Do not hard-code.
- **Consequences:** `FinalResult` stores computed component scores and the final grade; the exact
  formula is read from the active `GradeConfiguration`.

## ADR-0014: Unified Evaluation Model

- **Decision:** One `Evaluations` table with `EvaluationType` (COMPANY | ACADEMIC | DEFENSE) instead
  of separate company/academic evaluation tables; `EvaluationScore` rows reference a criterion.
- **Context:** Prisma cannot describe one `EvaluationScore` belonging to one of two different
  tables cleanly; a single typed evaluation with required registrar fields is simpler and
  matches the configurable-rubric design. Defense scores use `DefenseScore` (session panel context).
- **Consequences:** Queries filter evaluations by `evaluationType`; results per type are
  aggregated by the final-grade logic later.

## ADR-0015: Document Manager Stores Metadata, Not Binary

- **Decision:** `Document` stores `fileName`, `filePath`, `mimeType`, `fileSize` — the actual file
  lives on disk/object storage.
- **Context:** Avoid storing binaries inside MySQL.
- **Consequences:** Upload/verification flows (later stage) will write the file out and record the path.

## ADR-0016: Support Letter Stores QR Token Now, Generation Later

- **Decision:** `SupportLetter` includes unique `qrToken`, `letterNumber`, `issueDate`;
  QR generation/verification endpoints are out of scope for Stage 02.
- **Consequences:** Token can be generated and verified in a later stage without schema changes.

## ADR-0017: Evaluations Reference BOTH a User and the Relevant Supervisor Profile

- **Decision:** `Evaluations` carries `evaluatorUserId` (who performed it) plus the specific
  `companySupervisorId` or `academicSupervisorId`.
- **Context:** A supervisor may leave (`isActive = false`) yet their historical evaluations must
  remain valid and attributable.
- **Consequences:** Evaluations survive supervisor account changes because they capture the
  profile reference at evaluation time.

## ADR-0018: Security-First User Foundation

- **Decision:** `User.passwordHash` only; `email` unique; `UserRoleAssignment` for many roles;
  inactive users remain in the database; no tokens stored in business tables.
- **Context:** Stage 02 groundwork — authentication itself is a later stage.
- **Consequences:** Auth flows later can rely on a clean account/role foundation.

---

## Open Items (NEEDS UNIVERSITY CONFIRMATION)

- Exact final grading formula and approval authority for final grades.
- Exact internship duration per department.
- Exact required documents and evaluation rubric.
- Exact defense rules.
- Supervisor workload limits (configurable values).

---

## Stage 04 Decisions

### ADR-DB-01: Supervisor Reassignment Requires Multiple Assignments Per Placement

- **Decision:** Remove `@@unique([placementId])` from `SupervisorAssignment` and change
  `Placement.supervisorAssignment` to `Placement.supervisorAssignments SupervisorAssignment[]`.
- **Context:** §14 — a student reassigned from Supervisor X to Supervisor Y must preserve the
  full history. With a unique constraint, only one assignment row could exist per placement,
  forcing either loss of history or a service-level workaround.
- **Consequences:** Each placement can now have multiple assignment records distinguished by
  `status` (PROPOSED/APPROVED/REJECTED/CANCELLED). The application layer must identify the
  "current" assignment by filtering for `status = APPROVED`. Historical rows survive
  supervisor deactivation.

### ADR-DB-02: Composite Unique Constraints for Duplicate Prevention

- **Decision:** Add composite unique constraints on:
  - `evaluation_scores(evaluationId, criterionId)` — prevents duplicate criterion scores
  - `weekly_reports(placementId, weekNumber)` — prevents duplicate weekly reports
  - `attendance_records(placementId, attendanceDate)` — prevents duplicate attendance records
- **Context:** §17, §18, §24 — these duplicates are invalid business data; preventing them at
  the database level provides defense-in-depth alongside application validation.
- **Consequences:** Application code inserting these records may receive Prisma `P2002` errors
  on duplicate attempts. Services must handle this gracefully.

### ADR-DB-03: Score Validation Remains Service-Layer Responsibility

- **Decision:** Do NOT add `CHECK` constraints on `EvaluationScore.score` for non-negative
  values or `score ≤ criterion.maxScore`.
- **Context:** MySQL/MariaDB 10.4 does not enforce CHECK constraints. Adding application-level
  validation in Prisma schemas (via `@check`) would require Prisma 5.8+ raw CHECK emulation
  or a migration-level constraint, which adds complexity beyond the current scope.
- **Consequences:** Negative scores and scores exceeding the criterion maximum must be enforced
  in the service layer during evaluation submission.

### ADR-DB-04: EvaluationType ↔ Profile Consistency Is Service-Level

- **Decision:** `Evaluations.companySupervisorId` and `Evaluations.academicSupervisorId` are
  both nullable. No constraint enforces that exactly one is set based on `evaluationType`.
- **Context:** Prisma cannot express conditional non-nullability (e.g. "if type=COMPANY then
  companySupervisorId is required"). The business rules are complex and varying.
- **Consequences:** The evaluation service must validate that the correct supervisor profile
  is populated based on `evaluationType` before persisting an evaluation.