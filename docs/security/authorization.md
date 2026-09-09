# Security — Authorization

Stage 07 — Security, Authorization & Business Rules.

## 1. Principle

Authorization is **server-side only**. The frontend is never trusted for roles, ownership,
organization, department, or approval authority. Authority is derived from the authenticated user
(`req.user`) plus server-loaded data — never from `req.body.role`, `req.body.userId`,
`req.body.organizationId`, or `req.body.departmentId`.

```
authenticateRequest
   ↓
requireRole(...)
   ↓
requirePermission(...)        (permission registry)
   ↓
requireResourceAccess(check)  (ownership/scope predicate against the DB)
   ↓
business rule (service layer)
   ↓
controller/service
   ↓
database
```

## 2. Roles

The five primary operational roles (Stage 07 §5; `UserRole` enum in `server/prisma/schema.prisma`):
`STUDENT`, `COMPANY_SUPERVISOR`, `ACADEMIC_SUPERVISOR`, `COORDINATOR`, `HOD`. A user may hold multiple
roles via `UserRoleAssignment`. No extra operational roles are invented.

Role information in JWT/`req.user` is convenience only; the authoritative derivation re-reads
`roleAssignments` from the database on every authenticated request.

## 3. Reusable middleware (`server/src/middleware/authorize.js`)

| Middleware | Purpose |
| ---------- | ------- |
| `requireRole(...roles)` | Authenticated user must hold at least one of the given roles. |
| `requirePermission(permission)` | Authenticated user must hold the given permission (baseline permission map in `server/src/auth/permissions.js`). |
| `requireResourceAccess(check)` | Async predicate `(req) => resource\|falsy`. Falsy → `404 NOT_FOUND` (never leaks existence), truthy → attached as `req.resource` and passed to the controller/service. |

Denials produce `403 FORBIDDEN` `"Insufficient permissions"` and write a `UNAUTHORIZED_ACCESS` audit
record (actor, route, IP, user agent).

## 4. IDOR / existence policy

- A resource that is **absent or not owned/scoped** to the caller returns `404 NOT_FOUND`
  (`requireResourceAccess`), so a caller cannot distinguish "does not exist" from "not yours".
- A logged-in user without the required **role** returns `403 FORBIDDEN`.
- This split matches Stage 07 §51 (403 when existence may be known; 404 where hiding existence is
  appropriate) — for resources, existence is always hidden.

## 5. Mass-assignment prevention

- All request bodies are validated against **strict** Zod schemas (unknown fields → `422`).
- Controllers/services copy only explicitly allowed, validated fields into Prisma — never `req.body`
  directly. `id`, `createdAt`, `updatedAt`, `passwordHash`, and approval fields are server-set only.
- See `server/src/middleware/validate.js` and `server/src/validators/`.

## 6. Baseline permissions

`getPermissionsForRoles(roles)` in `server/src/auth/permissions.js` maps the five roles to an explicit
permission set. The map is the single baseline that later stages extend per endpoint; endpoint-level
assignments follow the Stage 05 authorization summary in
[authorization.md](/docs/api/authorization.md).

## 7. Reference

- `server/src/middleware/authenticate.js` — authentication gate.
- `server/src/middleware/authorize.js` — `requireRole` / `requirePermission` / `requireResourceAccess`.
- `server/src/auth/permissions.js` — role → permission baseline.
- `server/src/services/auditService.js` — `auditUnauthorizedAccess`.
- `server/src/middleware/validate.js` — strict Zod validation.
- API contract [authorization.md](/docs/api/authorization.md), [data-scope.md](/docs/security/data-scope.md).