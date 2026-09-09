# Security — Authentication

Stage 07 — Security, Authorization & Business Rules.

## 1. Overview

Authentication is implemented **centrally** and lives in `server/src/auth/`, `server/src/middleware/`,
and `server/src/services/authService.js`. There is exactly **one** authentication architecture (JWT,
two-token). No second authentication layer is introduced.

```
Client
  ↓
POST /api/v1/auth/login
  ↓
Validate credentials (Zod)              → 422 VALIDATION_ERROR
  ↓
Look up User by email
  ↓
Reject inactive accounts                → 401 "Account is not active"
  ↓
Verify Argon2id password hash           → 401 "Invalid email or password"
  ↓
Create access token (short-lived JWT)
  ↓
Create refresh token (long-lived JWT)
  ↓
Persist hashed refresh session          → SHA-256, family chain
  ↓
Return authentication response
```

Failures always return `401` with a generic, non-enumerating message. Credential checks never reveal
whether the email or the password was the problem.

## 2. Endpoints (Stage 05 contract)

Implemented and mounted under `/api/v1/auth`.

| Endpoint | Auth | Rate limit | Notes |
| -------- | ---- | ---------- | ----- |
| `POST /auth/login` | PUBLIC | `loginLimiter` | Returns access + refresh + minimal user identity |
| `POST /auth/refresh` | PUBLIC | `refreshLimiter` | Rotates the refresh token; reuse revokes the family |
| `POST /auth/logout` | AUTHENTICATED | — | Revokes the presented refresh session (or all of them) |
| `GET /auth/me` | AUTHENTICATED | — | Current authenticated identity + roles (server-derived) |

Responses use the Stage 05 envelope (`success`, `message`, `data`). Credentials and `passwordHash` are
never returned or logged.

## 3. Password security

- **Hashing:** Argon2id (`argon2` package) — `memoryCost 65536` (64 MiB), `timeCost 3`, `parallelism 4`
  (OWASP-aligned). See `server/src/auth/password.js`.
- **Strength rules:** configurable via `PASSWORD_MIN_LENGTH` (default 8), `PASSWORD_MAX_LENGTH`
  (default 128), `PASSWORD_REQUIRE_COMPLEXITY` (default: at least three of lower/upper/digit/symbol).
  See `PASSWORD_POLICY` in `server/src/config/env.js`.
- **Never logged:** passwords, password hashes, access tokens, refresh tokens.

## 4. Failure handling / lock strategy

- Generic `401` on wrong credentials (no enumeration).
- Rate limiting on `/auth/login` and `/auth/refresh` (see [token-security.md](/docs/security/token-security.md)
  and `server/src/middleware/rateLimiter.js`).
- Failed logins are audited (`LOGIN_FAILURE`) with the attempted email and — when the account exists —
  the user ID. No account lockout is hard-coded; rate limiting is the configured abuse control.

## 5. Reference implementation

- `server/src/auth/password.js` — Argon2id hash/verify, strength validation.
- `server/src/auth/token.js` — JWT signing/verification (HS256, `type` claim).
- `server/src/auth/refreshTokenStore.js` — hashed refresh-session persistence.
- `server/src/services/authService.js` — login/refresh/logout/me orchestration + audit.
- `server/src/middleware/authenticate.js` — centralized `authenticateRequest`.
- `server/src/middleware/rateLimiter.js` — login/refresh/api limiters.
- `server/src/validators/authValidators.js` — Zod schemas (strict).
- `server/src/routes/v1/authRoutes.js` — route wiring.

See also: [token-security.md](/docs/security/token-security.md), [authorization.md](/docs/security/authorization.md),
API contract [authentication.md](/docs/api/authentication.md).