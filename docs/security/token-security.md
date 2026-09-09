# Security — Token Security

Stage 07 — Security, Authorization & Business Rules.

## 1. Two-token JWT strategy

Resolves ADR-API-03 (documented, not hard-fixed in Stage 05) into the storage-backed
refresh-token architecture below. Persistent refresh sessions required a documented schema addition:
the `RefreshToken` model (only schema change in Stage 07) — no business table is repurposed.

| | Access token | Refresh token |
| --- | --- | --- |
| Lifetime | short-lived (default `15m`) | longer-lived (default `7d`) |
| Uses | API authorization (Bearer) | obtain new access token |
| Revocable | no (stateless) until expiry | yes (server-side session record) |
| Persisted | no | yes — **SHA-256 hash only** |

## 2. Access token (`server/src/auth/token.js`)

- Algorithm: **HS256**.
- Claims (minimal, no sensitive data): `sub` (userId), `jti` (random UUID), `iat`, `exp`, `type:
  'access'`, plus `email` and `roles` (convenience only — server re-derives roles from the DB).
- Secret: `JWT_ACCESS_SECRET` from environment only (placeholder in `.env.example`, never committed).
- Validation: verify signature + expiry + `algorithms: ['HS256']` + `type: 'access'` (prevents
  cross-use). Failures: 401 `"Token expired"` / `"Invalid token"` / `"Authentication required"`.
- Do not place passwords or unnecessary personal data in JWTs.

## 3. Refresh token & session store (`server/src/auth/refreshTokenStore.js`)

- Claims: `sub`, `jti` (session id), `familyId`, `iat`, `exp`, `type: 'refresh'`. Signed with
  `JWT_REFRESH_SECRET` (HS256).
- **Persistence:** only `sha256(token)` is stored (`RefreshToken.tokenHash`, unique). Raw refresh
  tokens are never stored.
- **Session record** (Prisma `RefreshToken`): userId, familyId, tokenHash, expiresAt, revokedAt,
  rotatedAt, ipAddress, userAgent.
- **Rotation:** each `/refresh` marks the presented session `rotatedAt` and creates a new session in
  the same `familyId` chain.
- **Reuse detection:** presenting an already-rotated/revoked token rejects the request (`401`) and
  **revokes the entire family** (`revokeFamily`), because reuse implies the token was stolen. A
  `TOKEN_REUSE` audit event is written.
- **Revocation:** logout revokes the presented session (or all sessions for the user when no token is
  supplied); `revokeAllForUser`.
- **Expiry:** expired sessions are rejected (`expiresAt` matches the same JWT `exp`).
- **Cleanup:** expired sessions are filtered out at lookup time; a background cleanup job may be added
  in a later stage.

## 4. Storage placement decision

Refresh tokens stay in the **JSON payload / non-persistent client storage** with server-side
revocation as the security control. Secure `HttpOnly` cookies with `SameSite` were considered per
Stage 07 §10/§45; they require a browser cookie architecture not present in the current deployment
(this is a documented trade-off, and the design keeps cookie support viable). Because refresh tokens
are not in cookies, a CSRF token is not currently required; see [[CSRF/XSS strategy]] below.

## 5. Rate limiting (`server/src/middleware/rateLimiter.js`)

Configurable via `RATE_LIMIT_*` env vars; defaults are generous for normal university use:

| Limiter | Endpoint(s) | Default |
| ------- | ----------- | ------- |
| `apiLimiter` | all `/api` | 600 / 15 min |
| `loginLimiter` | `POST /auth/login` | 20 / 15 min |
| `refreshLimiter` | `POST /auth/refresh` | 60 / 15 min |
| `passwordLimiter` | password operations (reserved) | 10 / 15 min |
| `publicVerificationLimiter` | public QR verification (reserved) | 60 / 15 min |
| `uploadLimiter` | file upload (reserved) | 30 / hour |

429 responses use the Stage 05 envelope with `code: 'RATE_LIMITED'`.

## 6. CSRF / XSS strategy

- **CSRF:** not required while refresh tokens are not carried in cookies. If cookies are adopted
  later, use `SameSite` + strict Same-Origin checks + a CSRF token; no `*` CORS in production.
- **XSS:** React escaping is the default; never render `dangerouslySetInnerHTML` without sanitization;
  all user-generated content is treated as untrusted.

## 7. Reference

- `server/src/auth/token.js`, `server/src/auth/refreshTokenStore.js`
- `server/src/services/authService.js` (rotation + reuse detection orchestration)
- `server/src/middleware/rateLimiter.js`, `server/src/middleware/authenticate.js`
- Schema: `RefreshToken` model + migration `20260909120000_stage07_refresh_token_security`
- ADR-SEC-02, ADR-SEC-03; API contract [authentication.md](/docs/api/authentication.md).