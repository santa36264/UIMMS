# Security — Testing Strategy

Stage 07 — Security, Authorization & Business Rules.

## 1. Approach

Security-relevant behavior is tested at the API boundary with a temporary, disposable user, then
the test account is deleted and its records cleaned up (no production bypasses). Because the project
has no automated test runner yet (see [docs/testing/README.md](/docs/testing/README.md)), the Stage 07
foundation was validated with an **end-to-end smoke harness** exercising the live HTTP API, plus
`node --check` syntax validation and an app-import smoke test.

## 2. Authentication tests

- Invalid credentials → `401`, generic `"Invalid email or password"` (no enumeration), `LOGIN_FAILURE`
  audited.
- Malformed / missing token → `401` `"Invalid token"` / `"Authentication required"`.
- Inactive account → `401`.
- Expired refresh token → `401` (rejected).
- Rotated refresh token reuse → `401`, family revoked, `TOKEN_REUSE` audited.
- Refresh of a token that was reused/revoked → `401` (fresh sibling rejected).
- Logged-out refresh token → `401` (revocation works).

## 3. Authorization tests

Planned for feature stages (patterns ready in `requireRole` / `requirePermission` /
`requireResourceAccess`):

- Wrong role / missing role → `403 FORBIDDEN` + `UNAUTHORIZED_ACCESS` audit.
- IDOR attempt (Student A requests `/students/student-B`) → denied (404 per policy).
- Company supervisor requests another organization's placement → denied.
- Academic supervisor requests an unassigned student → denied.
- Arbitrary `departmentId` / `organizationId` query bypass → denied.

## 4. Business-rule tests (planned)

- Invalid placement status transition → `409 CONFLICT`.
- Duplicate evaluation / weekly report (placement+week) / attendance (placement+date) → `409`.
- Score above `criterion.maxScore` → `422 VALIDATION_ERROR`.
- Unauthorized supervisor reassignment / final-result approval → denied.
- Offline duplicate re-submission → idempotent (no duplicate records).

## 5. File security tests (planned)

- Invalid MIME type → rejected; oversized file (> `MAX_FILE_SIZE_BYTES`, default 10 MB) → `413`.
- Dangerous filename / path traversal → rejected / sanitized (generated filenames).
- Unauthorized download → denied (authorized download endpoints only).

## 6. Rate-limit tests

- Repeated login failures → `429 RATE_LIMITED` (verified in smoke test: `loginLimiter` activated
  within expected request count; limit configurable via env).
- Repeated refresh/sensitive requests → `429` per configured limits.

## 7. Stage 07 validation evidence

- End-to-end smoke test: **26/26 PASS** covering login (valid/invalid/validation/strict), `/me`,
  refresh rotation, reuse detection + family revocation, logout revocation, persisted hashed sessions,
  audit records (`LOGIN_SUCCESS`, `LOGIN_FAILURE`, `REFRESH_SUCCESS`, `TOKEN_REUSE`, `LOGOUT`), and
  login rate limiting. Test user and its refresh families were deleted afterward.
- `node --check` on all changed modules: clean.
- App import smoke test: clean (routes mounted).
- `npx prisma validate` / `prisma migrate status`: clean.

## 8. Reference

- `node --check` & import smoke test — run ad hoc during Stage 07.
- Future: introduce a lightweight HTTP test harness (e.g., Node `node:test` + supertest/fetch) in a
  later stage; keep the disposable-user + cleanup pattern.