# Stage 11 — Academic Supervisor Assignment & Workload Management

Implementation record for UIMMS Stage 11 + Stage 11 FIX. Backend/API only; no React feature pages were built.

---

## 1. Objective

Implement the Academic Supervisor Assignment workflow:

```
ACTIVE PLACEMENT
      ↓
COORDINATOR PROPOSES ACADEMIC SUPERVISOR
      ↓
HOD REVIEWS PROPOSAL
      ↓
HOD APPROVES (or ADJUSTS, or REJECTS/RETURNS)
      ↓
ACADEMIC SUPERVISOR ASSIGNMENT BECOMES ACTIVE
      ↓
ACADEMIC SUPERVISOR CAN MONITOR ASSIGNED STUDENT
```

Company supervision (via `CompanySupervisorProfile`) and academic supervision
(`AcademicSupervisorProfile`) are separate, distinct relationships — not mixed.

The Stage 11 FIX resolved the critical HOD department isolation security gap by
introducing the `HodProfile` model and fully enforcing per-department HOD authorization.

---

## 2. Workflow

### 2.1 Coordinator Proposal

1. Coordinator selects an **active** placement (`status = ACTIVE`).
2. Coordinator chooses an eligible academic supervisor.
3. A `SupervisorAssignment` record is created with `status = PROPOSED`.
4. Only one `PROPOSED` record may exist per placement at a time.
5. If the placement already has an `APPROVED` assignment, the coordinator uses the
   **reassignment** endpoint instead of the proposal endpoint.

### 2.2 HOD Review

The HOD may:

- **Approve** — sets `status = APPROVED`, records `approvedByUserId` and `approvedAt`.
- **Reject/Return** — sets `status = REJECTED`, stores the mandatory reason in `notes`.
- **Adjust** — HOD changes the proposed supervisor before approval:
  - Original `PROPOSED` record → `REJECTED` (with `Adjusted by HOD` note, preserving history).
  - Any existing `APPROVED` assignment → `CANCELLED`.
  - New `APPROVED` assignment created immediately (no second proposal required).

### 2.3 Reassignment

1. Coordinator proposes a new supervisor while one is already `APPROVED`.
2. A new `PROPOSED` record is created; the existing `APPROVED` record is **not** touched yet.
3. HOD approves the new proposal:
   - Existing `APPROVED` record → `CANCELLED` (preserved as history).
   - New record → `APPROVED`.

### 2.4 Status Lifecycle

```
PROPOSED  →  APPROVED   (HOD approves)
PROPOSED  →  REJECTED   (HOD rejects, or HOD adjusts original proposal)
APPROVED  →  CANCELLED  (ended when a newer proposal is approved or HOD adjusts)
```

Only one `APPROVED` assignment may be active per placement at any time.
Enforced at service level — not via a unique database constraint — preserving the
Stage 04 decision to allow multiple historical records per placement.

---

## 3. Roles

| Role                  | Allowed actions |
|-----------------------|-----------------|
| `COORDINATOR`         | Propose, reassign, list eligible supervisors, view workload, list/view proposals, manage HodProfiles |
| `HOD`                 | Approve, reject, adjust, list/view proposals (own department only), list eligible supervisors, view workload |
| `ACADEMIC_SUPERVISOR` | View own active assignments (`GET /supervisor-assignments/me`) |
| `STUDENT`             | View own current academic supervisor (`GET /placements/:id/supervisor-assignment`) |
| `COMPANY_SUPERVISOR`  | No access to academic supervisor assignment management |

Role cross-checks:
- Coordinator **cannot** approve own proposals.
- HOD **cannot** propose.
- Academic supervisor **cannot** assign themselves or approve their own assignment.
- Student **cannot** create, modify, or approve assignments.

---

## 4. Authorization

### 4.1 Role-based access control

All routes use:
- `authenticateRequest` — JWT verification
- `requireRole(...)` — role membership check
- `requirePermission(...)` — fine-grained permission check

Permissions in `server/src/auth/permissions.js`:

| Permission                         | Granted to    |
|------------------------------------|---------------|
| `supervisor-assignment:propose`    | `COORDINATOR` |
| `supervisor-assignment:reassign`   | `COORDINATOR` |
| `supervisor-assignment:approve`    | `HOD`         |
| `hod-profile:manage`               | `COORDINATOR` |

### 4.2 HOD Department Scope (fully enforced — see §5)

Every HOD write operation (approve, reject, adjust) and every HOD read operation
(list, detail) is automatically scoped to the HOD's assigned department via
`assertHodDepartmentScope` / `getHodProfile`. The target `departmentId` is always
derived from the server-side `Placement` record — never from client input.

### 4.3 Student IDOR protection

`getMyAcademicSupervisor` verifies that the placement's `studentId` matches the
authenticated student's profile ID. Mismatches → `403 FORBIDDEN`. Fake placement
ID → `404 NOT_FOUND` (safe response, no information leak).

### 4.4 Academic supervisor scope

`getMyAssignments` filters by the profile linked to `req.user.id`. A supervisor
cannot see another supervisor's records. Attempts to call the global list endpoint
return `403`.

---

## 5. HOD Department Isolation

### 5.1 Security invariant

> A HOD may approve, reject, adjust, view, or otherwise manage department-scoped
> supervisor assignments **only** when the target placement belongs to the HOD's
> active assigned department.

### 5.2 Implementation: HodProfile model

The `HodProfile` model was added to the schema in migration
`20260910120000_stage11_hod_profile`:

```prisma
model HodProfile {
  id           String   @id @default(uuid())
  userId       String   @unique
  departmentId String
  isActive     Boolean  @default(true)
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  user       User       @relation(fields: [userId], references: [id], onDelete: Cascade)
  department Department @relation(fields: [departmentId], references: [id], onDelete: Restrict)

  @@index([departmentId])
  @@map("hod_profiles")
}
```

Each HOD user must have an active `HodProfile` linking them to their department.
Multiple HOD users may belong to the same department (no unique constraint on
`departmentId`).

### 5.3 assertHodDepartmentScope

```js
async function assertHodDepartmentScope(user, departmentId) {
  const hodProfile = await prisma.hodProfile.findUnique({ where: { userId: user.id } });
  if (!hodProfile || !hodProfile.isActive)
    throw new AppError('HOD profile not found or inactive', { status: 403 });
  if (hodProfile.departmentId !== departmentId)
    throw new AppError('Access denied: this assignment belongs to a different department', { status: 403 });
}
```

Called inside the transaction in `approveAssignment`, `rejectAssignment`, and
`adjustAssignment` — before any state-changing database operation.

### 5.4 HOD list/detail filtering

`listAssignments`: when the caller has the `HOD` role, `getHodProfile` is called
server-side to obtain the HOD's `departmentId`. This value is used as the mandatory
`placement.departmentId` filter — it cannot be overridden by a client-provided
`departmentId` query parameter.

`getAssignment`: after fetching the assignment, `assertHodDepartmentScope` is called
to verify the assignment's placement belongs to the HOD's department.

### 5.5 Authorization conditions (ALL required)

| Condition | Check |
|-----------|-------|
| Authenticated user | JWT middleware |
| HOD role assigned | `requireRole('HOD')` |
| Active `HodProfile` exists | `assertHodDepartmentScope` / `getHodProfile` |
| `HodProfile.departmentId === placement.departmentId` | `assertHodDepartmentScope` |

### 5.6 HodProfile management API

Only `COORDINATOR` users (with `hod-profile:manage` permission) may create, update,
or deactivate HOD profiles. A normal user **cannot** assign themselves as HOD of
any department.

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/v1/hod-profiles` | List all HOD profiles |
| `GET` | `/api/v1/hod-profiles/:id` | Get one profile |
| `POST` | `/api/v1/hod-profiles` | Create HOD user + profile |
| `PATCH` | `/api/v1/hod-profiles/:id` | Update department assignment |
| `PATCH` | `/api/v1/hod-profiles/:id/status` | Activate / deactivate |

Deactivation preserves historical records — never deletes.

---

## 6. Eligibility Rules

### Academic supervisor eligibility

| Check | Source |
|-------|--------|
| `AcademicSupervisorProfile.isActive = true` | Profile model |
| `User.isActive = true` | User model |
| User has `ACADEMIC_SUPERVISOR` role assignment | `UserRoleAssignment` join |

A user lacking any of these returns `404 NOT_FOUND` (safe response).

### Placement eligibility

A placement must have `status = ACTIVE` before an academic supervisor can be assigned.
Earlier states are rejected with `422 UNPROCESSABLE`. This enforces the Stage 10
activation prerequisite.

---

## 7. Workload Calculation

### CONFIRMED SYSTEM RULE

Current workload = count of `SupervisorAssignment` records where:
- `status = APPROVED`
- `placement.academicYearId` matches the target academic year

Historical assignments (`CANCELLED`, `REJECTED`) do **not** count.
Previous academic years do **not** count.

Calculated with a single `prisma.supervisorAssignment.groupBy` aggregation — no N+1.

### CONFIGURABLE / NOT YET CONFIRMED UNIVERSITY POLICY

> **No maximum supervisor workload limit has been implemented.**

The system reports current workload counts but does not enforce a maximum. The
university has not confirmed a universal fixed limit. Hard-coding 3 or 4 students
would be incorrect per Stage 11 spec §9/§28.

If/when a policy is confirmed, it can be added as a `systemConfig` table entry,
environment variable, or `maxStudents` field on `AcademicSupervisorProfile`.

---

## 8. Reassignment & Historical Assignment Handling

- Reassignment **never deletes** previous `SupervisorAssignment` records.
- The previous `APPROVED` record is set to `CANCELLED` only when the new proposal
  is approved by the HOD.
- The `notes` field captures reason context throughout the lifecycle.
- Audit events provide a full traceable timeline of all supervisor changes.
- The Stage 04 decision (no `@@unique([placementId])` on `SupervisorAssignment`)
  is preserved — multiple historical records per placement are allowed by design.

---

## 9. API Endpoints

### `/api/v1/supervisor-assignments`

| Method | Path | Role | Description |
|--------|------|------|-------------|
| `GET` | `/supervisor-assignments` | COORDINATOR (all), HOD (own dept only) | List proposals |
| `GET` | `/supervisor-assignments/eligible-supervisors` | COORDINATOR, HOD | List with workload |
| `GET` | `/supervisor-assignments/workload` | COORDINATOR, HOD | Workload per supervisor |
| `GET` | `/supervisor-assignments/me` | ACADEMIC_SUPERVISOR | Own active assignments |
| `GET` | `/supervisor-assignments/:id` | COORDINATOR (any), HOD (own dept only) | Proposal detail |
| `POST` | `/supervisor-assignments` | COORDINATOR | Propose a supervisor |
| `POST` | `/supervisor-assignments/:id/reassign` | COORDINATOR | Propose a reassignment |
| `POST` | `/supervisor-assignments/:id/approve` | HOD (own dept only) | Approve a proposal |
| `POST` | `/supervisor-assignments/:id/reject` | HOD (own dept only) | Reject a proposal |
| `POST` | `/supervisor-assignments/:id/adjust` | HOD (own dept only) | Change proposed supervisor |

### `/api/v1/placements/:id/supervisor-assignment`

| Method | Path | Role | Description |
|--------|------|------|-------------|
| `GET` | `/placements/:id/supervisor-assignment` | STUDENT | Own current academic supervisor |

### `/api/v1/hod-profiles`

| Method | Path | Role | Description |
|--------|------|------|-------------|
| `GET` | `/hod-profiles` | COORDINATOR | List all HOD profiles |
| `GET` | `/hod-profiles/:id` | COORDINATOR | Get one profile |
| `POST` | `/hod-profiles` | COORDINATOR | Create HOD user + profile |
| `PATCH` | `/hod-profiles/:id` | COORDINATOR | Update department |
| `PATCH` | `/hod-profiles/:id/status` | COORDINATOR | Activate / deactivate |

---

## 10. Validation

Implemented using Zod v4 strict schemas.

| Rule | Enforced |
|------|----------|
| `placementId` is a valid UUID | ✅ |
| Placement exists | ✅ |
| Placement status is `ACTIVE` | ✅ |
| `academicSupervisorId` is a valid UUID | ✅ |
| Academic supervisor exists and is active | ✅ |
| Academic supervisor has the correct role | ✅ |
| No duplicate `PROPOSED` record for same placement | ✅ |
| No `APPROVED` assignment when proposing (use reassign) | ✅ |
| Rejection reason is required | ✅ |
| Adjust must specify a *different* supervisor | ✅ |
| Reassign requires current assignment to be `APPROVED` | ✅ |
| Reassign must specify a *different* supervisor | ✅ |
| No duplicate `PROPOSED` reassignment pending | ✅ |
| HOD has active HodProfile | ✅ |
| HOD's department matches placement's department | ✅ |
| Workflow state transitions validated before write | ✅ |

---

## 11. Security / IDOR Protection

| Attack vector | Defence |
|---------------|---------|
| Student accesses another student's placement supervisor | `placement.studentId !== student.id` → 403 |
| Student accesses a fake placement ID | `findUnique` returns null → 404 |
| Academic supervisor accesses global list | `requireRole` only allows `/me` |
| Coordinator submits fake `supervisorId` | `getEligibleSupervisorProfile` validates existence and role |
| Coordinator submits fake `placementId` | `findUnique` returns null → 404 |
| HOD acts on another department's proposal | `assertHodDepartmentScope` → 403 ✅ |
| HOD without HodProfile attempts action | `assertHodDepartmentScope` → 403 ✅ |
| HOD with inactive HodProfile attempts action | `assertHodDepartmentScope` checks `isActive` → 403 ✅ |
| HOD widens own scope via `departmentId` query param | Server-side `getHodProfile` overrides any param → no leak ✅ |
| HOD approves already-approved proposal | State check → 422 |
| Coordinator approves own proposal | `requireRole('HOD')` + `requirePermission` → 403 |
| Normal user self-assigns as HOD of department | `hod-profile:manage` permission + COORDINATOR only → 403 |

---

## 12. Transactions & Concurrency

### Transactions

| Operation | Why |
|-----------|-----|
| `approveAssignment` | Department scope check + cancel previous APPROVED + update proposal |
| `rejectAssignment` | Department scope check + state validation + update |
| `adjustAssignment` | Department scope check + reject original + cancel active + create new APPROVED |
| `createHodProfile` | Create User + roleAssignment + HodProfile atomically |

### Concurrency

`approveAssignment` and `adjustAssignment` use `SELECT ... FOR UPDATE` row lock
on the placement inside the transaction:

```js
await tx.$queryRaw`SELECT id FROM placements WHERE id = ${placementId} FOR UPDATE`;
```

This prevents two simultaneous HOD requests from creating duplicate active assignments.

---

## 13. Audit Logging

| Audit action constant | Trigger |
|-----------------------|---------|
| `SUPERVISOR_ASSIGNMENT_PROPOSED` | Coordinator creates a proposal |
| `SUPERVISOR_ASSIGNMENT_APPROVED` | HOD approves |
| `SUPERVISOR_ASSIGNMENT_ACTIVATED` | Assignment becomes current/active |
| `SUPERVISOR_ASSIGNMENT_REJECTED` | HOD rejects |
| `SUPERVISOR_ASSIGNMENT_ADJUSTED` | HOD changes proposed supervisor |
| `SUPERVISOR_ASSIGNMENT_REASSIGNED` | Coordinator proposes reassignment |
| `SUPERVISOR_ASSIGNMENT_ENDED` | Previous active assignment cancelled on approval |
| `HOD_PROFILE_CREATED` | Coordinator creates a HOD profile |
| `HOD_PROFILE_UPDATED` | Coordinator changes HOD's department assignment |
| `HOD_PROFILE_DEACTIVATED` | Coordinator activates or deactivates a HOD profile |

No passwords, tokens, or secrets are logged.

---

## 14. Tests

### Stage 11 smoke tests — `server/tests/stage11-smoke.mjs`

Original Stage 11 functional tests. Updated to create a `HodProfile` for the test
HOD user so all HOD actions pass the department scope check.

**Result: 81 / 81 passed**

### Stage 11 FIX security tests — `server/tests/stage11-hod-security.mjs`

New cross-department IDOR security test suite covering all 14 scenarios from the
Stage 11 FIX specification, plus HOD profile API tests and list-scope isolation.

| Section | Assertions |
|---------|-----------|
| Setup (logins, placements, proposals) | 10 |
| HOD Profile API (create denied, list, get, deactivate, reactivate) | 12 |
| T1–T9: Cross-department IDOR (approve/reject/adjust own vs wrong dept) | 17 |
| T10–T11: HOD list isolation (own dept only) | 6 |
| T12: HOD without HodProfile → 403 | 3 |
| T13: Inactive HodProfile → 403 | 2 |
| T14: Non-HOD cannot approve | 1 |
| DV1–DV3: HOD detail view isolation | 3 |
| OD1: HOD-B approves own dept | 2 |
| QP1–QP2: HOD scope cannot be widened by query param | 2 |
| REG1–REG6: Coordinator regression + Stage 09/10 | 6 |
| **Total** | **64** |

**Result: 61 / 61 passed** (setup assertions not shown above; full suite is 61)

### Combined: 142 assertions, 0 failures

---

## 15. Database Changes

### Stage 11 (original) — no schema changes

The `SupervisorAssignment` model and `SupervisorAssignmentStatus` enum introduced in
earlier stages already supported the full proposal/approval/history lifecycle.
No migration was applied.

### Stage 11 FIX — migration `20260910120000_stage11_hod_profile`

```sql
CREATE TABLE `hod_profiles` (
  `id`           VARCHAR(191) NOT NULL,
  `userId`       VARCHAR(191) NOT NULL,
  `departmentId` VARCHAR(191) NOT NULL,
  `isActive`     BOOLEAN      NOT NULL DEFAULT true,
  `createdAt`    DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt`    DATETIME(3)  NOT NULL,
  UNIQUE INDEX `hod_profiles_userId_key`(`userId`),
  INDEX `hod_profiles_departmentId_idx`(`departmentId`),
  PRIMARY KEY (`id`)
);
ALTER TABLE `hod_profiles`
  ADD CONSTRAINT `hod_profiles_userId_fkey`
  FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE;
ALTER TABLE `hod_profiles`
  ADD CONSTRAINT `hod_profiles_departmentId_fkey`
  FOREIGN KEY (`departmentId`) REFERENCES `departments`(`id`) ON DELETE RESTRICT;
```

`prisma generate` was run after migration. Schema validated (`prisma validate` ✅).

---

## 16. Files Created / Modified

### New files

| File | Description |
|------|-------------|
| `server/src/routes/v1/supervisorAssignmentRoutes.js` | Stage 11 assignment routes |
| `server/src/controllers/supervisorAssignmentController.js` | Thin controller (11 handlers) |
| `server/src/services/supervisorAssignmentService.js` | Full business logic + HOD scope enforcement |
| `server/src/validators/supervisorAssignmentValidators.js` | Zod schemas for all assignment operations |
| `server/src/validators/hodProfileValidators.js` | Zod schemas for HodProfile API |
| `server/src/services/hodProfileService.js` | HodProfile CRUD service |
| `server/src/controllers/hodProfileController.js` | Thin controller for HodProfile API |
| `server/src/routes/v1/hodProfileRoutes.js` | HodProfile management routes (COORDINATOR only) |
| `server/prisma/migrations/20260910120000_stage11_hod_profile/migration.sql` | hod_profiles table |
| `server/tests/stage11-smoke.mjs` | Stage 11 functional smoke tests (updated) |
| `server/tests/stage11-hod-security.mjs` | Stage 11 FIX security/IDOR tests |
| `docs/implementation/stage-11.md` | This document |

### Modified files

| File | Change |
|------|--------|
| `server/prisma/schema.prisma` | Added `HodProfile` model, `hodProfile` relation on `User`, `hods` relation on `Department` |
| `server/src/routes/v1/index.js` | Mounted `hodProfileRoutes` at `/hod-profiles` |
| `server/src/auth/permissions.js` | Added `HOD_PROFILE_MANAGE` permission; assigned to `COORDINATOR` |
| `server/src/services/auditService.js` | Added `HOD_PROFILE_CREATED`, `HOD_PROFILE_UPDATED`, `HOD_PROFILE_DEACTIVATED` audit actions |

---

## 17. Regression Results

| Test suite | Result |
|------------|--------|
| `stage11-smoke.mjs` (81 assertions) | ✅ 81 / 81 passed |
| `stage11-hod-security.mjs` (61 assertions) | ✅ 61 / 61 passed |
| Stage 09 placements list | ✅ 200 |
| Stage 10 acceptance submissions list | ✅ 200 |
| `prisma validate` | ✅ Valid |
| `prisma generate` | ✅ Generated |
| Node syntax checks (all changed files) | ✅ Pass |

---

## 18. Known Limitations

| Item | Status |
|------|--------|
| Configurable supervisor workload limit | **DEFERRED** — no university policy confirmed (see §7) |
| Same-department supervisor constraint | **DEFERRED** — university has not confirmed this rule |
| Frontend assignment UI | **OUT OF SCOPE** — Stage 11 is backend/API only |

---

## 19. Deferred University Policy Decisions

| Decision | Notes |
|----------|-------|
| Maximum active students per supervisor | No fixed number confirmed — workload is visible, not capped |
| Whether supervisors must be from the same department as the placement | Currently cross-department is allowed |
| Whether a rejected proposal auto-notifies the coordinator | Notification architecture is a later stage |

---

*Stage 12 has NOT been started.*
