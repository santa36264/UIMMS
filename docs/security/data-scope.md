# Security — Data Scope & IDOR Prevention

Stage 07 — Security, Authorization & Business Rules.

## 1. Rule

Every resource endpoint authorizes against the **actual database record**. `findById(id)` alone is
never sufficient — ownership/scope must be checked server-side before the resource is returned.
Changing an ID in a URL must never grant access to another student's placement, logbook, evaluation,
document, or grade.

```
authenticated user
   ↓
resource lookup
   ↓
ownership / organization / assignment / department scope check
   ↓
authorized?
   ↓
return resource
```

## 2. Per-role scope

### STUDENT — own data only
- Accessible: own profiles, placement requests, placements, logbook, weekly reports, attendance,
  documents, evaluations, support letters, final results.
- Pattern: `where: { studentProfile: { userId: req.user.id } }`.
- Never access Student B's records by changing an ID.

### COMPANY_SUPERVISOR — organization-scoped
- Chain: `CompanySupervisorProfile → Organization → Authorized placements → UIMMS students`.
- Access to students/placements is through the supervisor's **own profile → organization → placement**
  relationship — never a blanket organization grant and never by modifying `organizationId`,
  `placementId`, or `studentId` in the request.
- Scope is derived server-side from the authenticated company supervisor.
- (Future placement tables will enforce `where: { companySupervisorId: <own profile id> }`.)

### ACADEMIC_SUPERVISOR — assignment-scoped
- Only `SupervisorAssignment` records with `academicSupervisorId = <own profile id>` and `APPROVED`.
- `academicSupervisorId` supplied by the client is never trusted.

### COORDINATOR — operational university-wide
- Internship records across participating departments; organizations, requests, placements, support
  letters, supervisor proposals, defense/analytics operations — per the permission baseline. Scope
  filters (organization/department/year) that are granted are still optional filters, not unchecked
  bypasses.

### HOD — department-scoped
- Department-level internship information and approvals for their department.
- An arbitrary `departmentId` query parameter must never bypass scope.
- Coordinator retains broader operational access per confirmed authorization; HOD does not
  automatically inherit every Coordinator task.

## 3. Isolation guarantees

- **Company supervisor isolation:** cannot access another organization's placements/students by
  modifying `organizationId`/`placementId`/`studentId`.
- **One-university isolation:** UIMMS models exactly one university. Company supervisors see only
  UIMMS students. No multi-university tenancy.
- **Persistent organizations:** an organization is one record across academic years (never
  `Company A 2024` + `Company A 2025`); historical placements stay with it.
- **Persistent company supervisor accounts:** a supervisor account persists across departments, years,
  and periods; leaving the company means `isActive=false` — history (evaluations, placements,
  supervision) is preserved and remains auditable, never deleted.
- **Deactivation over deletion:** historical users are deactivated, not deleted.

## 4. Data minimization

Only information required for the current role and task is exposed:

- Company supervisors: no private university records, internal academic notes, unrelated grades, or
  audit logs.
- Students: no other students' data, coordinator internal notes, audit logs, or security information.
- No role receives unrestricted database access through the API.

## 5. Enforcement notes

- `requireResourceAccess(predicate)` performs the scope check against the DB and emits `404` for
  absent/unauthorized resources (no existence leak) — see [authorization.md](/docs/security/authorization.md).
- Business-rule violations emit `409 CONFLICT` / `422` per the error contract instead of leaking
  resource existence.
- These patterns are fiber for the feature stages: every endpoint in a later module composes
  `authenticateRequest → requireRole → requireResourceAccess/own-scope filter → service`.

## 6. Reference

- `server/src/middleware/authorize.js` — `requireResourceAccess`.
- `server/src/middleware/authenticate.js` — session → `req.user`.
- API contract [authorization.md](/docs/api/authorization.md) (§3 Data Scope).