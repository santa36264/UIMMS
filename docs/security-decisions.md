# Security Decisions (ADR-SEC)

Stage 07 — Security, Authorization & Business Rules.

Each record: Context, Decision, Consequences, Status. Where a decision already exists in Stage 05,
the Stage 05 ADR is referenced instead of duplicated.

---

## ADR-SEC-01 — JWT access-token architecture

- **Context:** Clients need short-lived authorization. Stage 05 ($8) specified JWT; payload details and
  validation were left open.
- **Decision:** HS256-signed access JWTs with a minimal payload (`sub`, `jti`, `iat`, `exp`,
  `type: 'access'`, plus `email`/`roles` as convenience). Secrets come from environment only
  (`JWT_ACCESS_SECRET`). Verification enforces signature, expiry, allowed algorithms, and the `type`
  claim. Roles are re-derived from the database on every request; the JWT role field is never
  authoritative.
- **Consequences:** Stateless verification (fast, scalable); role/status changes take effect at next
  token refresh. No revocation until token expiry (acceptable for 15-minute lifetime).
- **Status:** Accepted.

## ADR-SEC-02 — Refresh-token storage and rotation

- **Context:** ADR-API-03 deliberately left token storage/resolution open. Stage 07 §10–12 require
  revocable sessions, rotation, and reuse detection.
- **Decision:** Storage-backed refresh sessions. Only `sha256(token)` is persisted (never the raw
  token); each session records `familyId`, `expiresAt`, `revokedAt`, `rotatedAt`, IP, and UA. Every
  refresh rotates the token (mark old `rotatedAt`, create new session in the same family). Reuse of a
  rotated/revoked token rejects the request and **revokes the whole family**, with a `TOKEN_REUSE`
  audit event. Logout revokes the presented session (or all of the user's sessions). Requires the
  `RefreshToken` model (documented schema addition — no business table repurposed).
- **Consequences:** Strong eyes-safe rotation and theft detection; one indexed table grows with session
  history and needs eventual retention cleanup.
- **Status:** Accepted.

## ADR-SEC-03 — Password hashing with Argon2

- **Context:** Stage 07 §8 requires strong, non-plaintext password storage; Stage 03 architecture named
  Argon2.
- **Decision:** Argon2id with OWASP-aligned parameters (`memoryCost 65536` = 64 MiB, `timeCost 3`,
  `parallelism 4`) in `server/src/auth/password.js`. Strength rules are configurable via
  `PASSWORD_MIN_LENGTH` / `PASSWORD_MAX_LENGTH` / `PASSWORD_REQUIRE_COMPLEXITY`. Passwords and hashes
  are never logged or returned.
- **Consequences:** High CPU/memory cost per hash (acceptable for a university login volume);
  configurable policy avoids inventing institutional rules.
- **Status:** Accepted.

## ADR-SEC-04 — Server-side RBAC and data-scope authorization

- **Context:** Stage 07 §14–16; ADR-API-02 (server-side per-role scope). Stage 05 authorization summary
  must be enforced with reusable middleware, not controller duplication.
- **Decision:** Centralized middleware (`requireRole`, `requirePermission`, `requireResourceAccess`)
  composes as `authenticateRequest → requireRole → requireResourceAccess → service`. Authority comes
  only from `req.user` plus DB-loaded data; client-provided role/user/organization/department fields
  are never trusted. A baseline role→permission map lives in `server/src/auth/permissions.js`.
- **Consequences:** Single, reusable authorization layer; feature stages only compose it per endpoint.
- **Status:** Accepted.

## ADR-SEC-05 — Company supervisor organization isolation

- **Context:** Stage 07 §18/§58 require supervisor access to be organization-scoped and persistent.
- **Decision:** Access derives only from `CompanySupervisorProfile → Organization → placement`
  relationships resolved server-side. Request tampering of `organizationId`/`placementId`/`studentId`
  cannot widen scope. Organization and supervisor accounts persist across academic years;
  deactivation preserves all historical placements, evaluations, and supervision records.
- **Consequences:** Strong isolation with persistent, auditable history; enforcement occurs when
  placement tables are implemented (pattern fixed now).
- **Status:** Accepted (design) — enforcement pattern ready for feature stages.

## ADR-SEC-06 — IDOR prevention

- **Context:** Stage 07 §17/§51: resource existence must not be discoverable via ID guessing.
- **Decision:** Every resource endpoint authorizes against the actual DB record. `requireResourceAccess`
  returns `404 NOT_FOUND` for absent **or** unauthorized resources (existence is always hidden);
  role-level denials return `403 FORBIDDEN`. Both paths can write an audit event.
- **Consequences:** Consistent 403/404 policy; no existence leak through error differentiation.
- **Status:** Accepted.

## ADR-SEC-07 — Magic-link company evaluation security

- **Context:** Stage 07 §20; ADR-API-06 (registered account + secure token access).
- **Decision:** Token-mode evaluation tokens are cryptographically random, time-limited, single-use,
  mapped to exactly one authorized evaluation action, and stored hashed when persisted. Submission
  invalidates the token; expired and reused tokens are rejected. No unrelated student/university data
  is exposed through the flow.
- **Consequences:** Non-registered company evaluators can participate safely; schema for tokens
  deferred to the evaluation stage (pattern documented now).
- **Status:** Accepted (design) — implementation in the evaluation stage.

## ADR-SEC-08 — Public QR verification security

- **Context:** Stage 07 §21; ADR-API-09 (opaque `qrToken`).
- **Decision:** Public verification uses an opaque verification token and returns only limited document
  authenticity/status information — never private student data, internal notes, audit records, or
  sensitive contact information. Internal DB identifiers are not exposed unnecessarily.
- **Consequences:** Public, verifiable support letters without private-data leakage; abuse bounded by a
  public-verification rate limiter (reserved).
- **Status:** Accepted (design) — implementation in a later stage.

## ADR-SEC-09 — Private document access

- **Context:** Stage 07 §40/§41 require controlled document access.
- **Decision:** Uploaded files follow MIME allowlist, size limit (`MAX_FILE_SIZE_BYTES`, default
  10 MB per Stage 05), generated safe filenames, no executable extensions, no path traversal, storage
  outside publicly writable directories, and **authorized download endpoints** only — never direct
  static serving. Download flow: authenticate → identify document + placement → check role/scope →
  stream.
- **Consequences:** Defense-in-depth for documents; upload/download implementations occur in the file
  stage using these rules.
- **Status:** Accepted (design) — rate-limit and config scaffolding implemented.

## ADR-SEC-10 — Audit / security logging

- **Context:** Stage 07 §48/§49 require accountability with append-only logs.
- **Decision:** An append-only `AuditLog` service records actor, action, entity type/id, timestamp,
  IP, user agent, and relevant metadata. Wrappers cover login success/failure, logout, refresh
  success/failure, token reuse, unauthorized access, password/role changes, and document access.
  Passwords, tokens, and secrets are never logged. Audit data is not exposed to students or company
  supervisors.
- **Consequences:** Full accountability for security events; logs require coordinator/HOD-only access.
- **Status:** Accepted — wrappers implemented and exercised.

## ADR-SEC-11 — Offline synchronization / idempotency security

- **Context:** Stage 07 §31; ADR-API-05 (idempotency for offline/dangerous endpoints).
- **Decision:** Offline operations carry a client-generated ID/request identifier; the server treats
  retries idempotently (no duplicate records — returns the existing result). The authenticated student
  must be authorized for each synchronized record; client timestamps and ownership IDs are never
  trusted blindly. Server remains authoritative.
- **Consequences:** Safe offline-first logbook sync; uniqueness reinforced by DB constraints
  (placement+week, placement+date) when modules are built.
- **Status:** Accepted — pattern defined in `business-rules.md`; enforced in later stages.

## ADR-SEC-12 — Configurable business rules

- **Context:** Stage 07 §64/§74: university policies (internship duration, grading weights, approval
  authority, rubrics, defense rules, workload limits, required documents) must not be invented.
- **Decision:** These values remain **NEEDS UNIVERSITY CONFIRMATION / CONFIGURABLE**. No hard-coded
  3/4/5 workload limits or 40/20/40 weights anywhere. Configurable security controls (rate limits,
  password policy, file size, JWT lifetimes) are exposed via environment settings +
  `.env.example`.
- **Consequences:** Safe against inventing institutional policy; configuration surfaces exist for
  confirmed values.
- **Status:** Accepted.

---

## Index

| ADR | Decision | Reference |
| --- | -------- | --------- |
| ADR-SEC-01 | JWT access-token architecture | `server/src/auth/token.js` |
| ADR-SEC-02 | Refresh-token storage and rotation | `server/src/auth/refreshTokenStore.js`; builds on ADR-API-03 |
| ADR-SEC-03 | Password hashing with Argon2 | `server/src/auth/password.js` |
| ADR-SEC-04 | Server-side RBAC and data-scope authorization | `server/src/middleware/authorize.js`; builds on ADR-API-02 |
| ADR-SEC-05 | Company supervisor organization isolation | `docs/security/data-scope.md` |
| ADR-SEC-06 | IDOR prevention | `server/src/middleware/authorize.js` |
| ADR-SEC-07 | Magic-link evaluation security | design; builds on ADR-API-06 |
| ADR-SEC-08 | Public QR verification security | design; builds on ADR-API-09 |
| ADR-SEC-09 | Private document access | `server/src/config/env.js` (`MAX_FILE_SIZE_BYTES`) |
| ADR-SEC-10 | Audit/security logging | `server/src/services/auditService.js` |
| ADR-SEC-11 | Offline sync/idempotency security | `docs/security/business-rules.md`; builds on ADR-API-05 |
| ADR-SEC-12 | Configurable business rules | `server/src/config/env.js` + `.env.example` |