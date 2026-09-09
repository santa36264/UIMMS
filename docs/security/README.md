# Security

Stage 07 — Security, Authorization & Business Rules.

Security in UIMMS is **defense-in-depth**: frontend validation (UX only), API validation (Zod),
service-layer business rules (authoritative), server-side authorization with resource/scope checks,
and database constraints as a final integrity backstop. Backend is always authoritative.

## Documentation

| Document | Covers |
| -------- | ------ |
| [authentication.md](/docs/security/authentication.md) | Central JWT authentication, endpoints, Argon2id password security |
| [token-security.md](/docs/security/token-security.md) | Access/refresh tokens, persistence, rotation, reuse detection, rates, CSRF/XSS |
| [authorization.md](/docs/security/authorization.md) | Server-side RBAC, permission baseline, IDOR/existence policy, mass-assignment |
| [data-scope.md](/docs/security/data-scope.md) | Per-role data scope, org/department isolation, one-university rule |
| [business-rules.md](/docs/security/business-rules.md) | Server-enforced rules, transitions, idempotency, configurable items |
| [security-testing.md](/docs/security/security-testing.md) | Security test strategy + Stage 07 validation evidence |

Decisions: [docs/security-decisions.md](/docs/security-decisions.md) (ADR-SEC-01..12).

## Security foundation implemented (Stage 07)

Deliberately limited to the security foundation required to validate the architecture — full feature
modules (student, organization, placement, logbook, evaluation, defense, grade) are **not** part of
this stage.

- `server/src/auth/` — password hashing (Argon2id), JWT access/refresh (`type` claim), refresh-session
  store (SHA-256, family rotation, reuse detection), permission baseline map.
- `server/src/middleware/` — `authenticateRequest`, reusable `requireRole` / `requirePermission` /
  `requireResourceAccess`, strict Zod `validate`, central `rateLimiter`.
- `server/src/errors/` utilities — `AppError` + `ErrorCodes`; error handler maps Prisma errors and
  never leaks internals; 404 handler.
- `server/src/services/authService.js` — login / refresh (rotation + reuse) / logout / me with audit.
- `server/src/routes/v1/authRoutes.js` — `/api/v1/auth/*` mounted.
- `server/src/config/env.js` + `.env.example` — configurable `RATE_LIMIT_*`, `PASSWORD_*`,
  `MAX_FILE_SIZE_BYTES`; JWT secrets from env only.
- Prisma — `RefreshToken` model + migration (documented schema addition; the only schema change).

## Configurable security controls

`server/package.json` scripts and `server/.env.example` expose every tunable: JWT lifetimes
(default 15m / 7d), rate limits, password policy, file size. Never commit `.env` or real secrets.

## Security principles (Stage 07 §4)

Least privilege, deny by default, server-side authorization, explicit role checks, resource ownership
checks, data-scope checks, input validation, output minimization, secure password hashing,
short-lived access tokens, controlled refresh tokens, rate limiting, audit logging, secure file
handling, secure token generation, HTTPS in production. Never trust frontend roles, client-provided
IDs, or client-provided approval authority/status/scores.