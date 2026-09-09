# Decisions (ADR)

Architecture Decision Records (ADRs) will be recorded here.

Each decision: context, decision, consequences, and status.

## Stage 01

- ADR-0001: Monorepo with npm workspaces (no extra tooling) — see root `package.json`.
- ADR-0002: API versioned under `/api/v1`.
- ADR-0003: Prisma schema defines only datasource + generator in Stage 01; no business tables yet.

## Stage 02

- ADR-0004 through ADR-0018: Database architecture decisions (one university, persistent
  organizations/supervisors, historical records, centralized placement, configurable grading,
  unified evaluations, document metadata, QR token foundation, security-first users).
  Full records in [docs/database-decisions.md](/docs/database-decisions.md).

## Stage 03

Architecture and technical design decisions (ADR-ARCH-01 through ADR-ARCH-14):
layered React + Express client-server, `/api/v1` versioning, modular domain backend,
Prisma data access, JWT auth, Zod validation, persistent organizations and company
supervisors, configurable evaluation/grading, offline-first logbook, abstracted
notification and storage providers, public QR verification, centralized authorization.
Full records in [docs/architecture-decisions.md](/docs/architecture-decisions.md).

| ADR | Decision |
| --- | -------- |
| ADR-ARCH-01 | React + Node/Express layered client-server architecture |
| ADR-ARCH-02 | REST API versioned under `/api/v1` |
| ADR-ARCH-03 | Modular domain-based backend |
| ADR-ARCH-04 | Prisma as the database access layer |
| ADR-ARCH-05 | JWT authentication |
| ADR-ARCH-06 | Zod for request validation |
| ADR-ARCH-07 | Persistent organization model |
| ADR-ARCH-08 | Persistent company supervisor model |
| ADR-ARCH-09 | Configurable evaluation and grading |
| ADR-ARCH-10 | Offline-first student logbook architecture |
| ADR-ARCH-11 | Abstracted notification providers |
| ADR-ARCH-12 | Abstracted file storage |
| ADR-ARCH-13 | Public QR document verification |
| ADR-ARCH-14 | Centralized authorization on the backend |

## Stage 04

Schema validation and integration decisions (ADR-DB-01 through ADR-DB-04): persistent
organizations and company supervisors, historical placement records, configurable grading
weights, score bounds enforced at the service layer. Full records in
[docs/database-decisions.md](/docs/database-decisions.md).

| ADR | Decision |
| --- | -------- |
| ADR-DB-01 | Persistent organizations and company supervisors |
| ADR-DB-02 | Historical placement records with status history |
| ADR-DB-03 | Configurable grading weights (not hard-coded 40/20/40) |
| ADR-DB-04 | Score bounds enforced at the service layer |

## Stage 05

API specification and contract decisions (ADR-API-01 through ADR-API-10): standard response
envelope, server-side per-role authorization, JWT refresh-token strategy, controlled status
transitions, idempotency for offline/dangerous endpoints, company evaluation access modes,
pagination/sorting conventions, no silent support-letter regeneration, opaque QR verification,
configurable workload limits. Full records in [docs/api-decisions.md](/docs/api-decisions.md).

| ADR | Decision |
| --- | -------- |
| ADR-API-01 | Standard response envelope |
| ADR-API-02 | Authorization scope enforced server-side, per-role |
| ADR-API-03 | JWT with refresh-token strategy (documented, not hard-fixed) |
| ADR-API-04 | Controlled status transitions (no client arbitrary status) |
| ADR-API-05 | Idempotency for offline/dangerous endpoints |
| ADR-API-06 | Company evaluation: registered account + secure token access |
| ADR-API-07 | Pagination, filtering, sorting conventions |
| ADR-API-08 | No silent support-letter regeneration |
| ADR-API-09 | Public verification uses the opaque qrToken identifier |
| ADR-API-10 | Workload limits are configurable, not hard-coded |

## Stage 06

Frontend architecture and UI/UX specification decisions (ADR-FE-01 through ADR-FE-12):
feature-oriented React structure, client route protection (backend authoritative), Zustand for
global client state only, centralized Axios service layer, server-state vs global-state
separation, PWA architecture for the offline logbook, IndexedDB as sync cache only, reusable
component system with schema-accurate status badges, mobile-first responsive design, frontend
types mirroring the API contract, charts only where valuable with configurable (never
hard-coded) rules, and error UX mapping the API error contract. Full records in
[docs/frontend-decisions.md](/docs/frontend-decisions.md). Frontend specification documents in
[docs/frontend/](/docs/frontend).

| ADR | Decision |
| --- | -------- |
| ADR-FE-01 | Feature-oriented React architecture |
| ADR-FE-02 | Client route protection is UX-only; backend is authoritative |
| ADR-FE-03 | Zustand for global client state only |
| ADR-FE-04 | Centralized Axios service layer |
| ADR-FE-05 | Server state vs global state separation |
| ADR-FE-06 | PWA architecture for the offline logbook |
| ADR-FE-07 | IndexedDB is a sync queue/cache, not an authoritative database |
| ADR-FE-08 | Reusable, role-independent component system with consistent status badges |
| ADR-FE-09 | Mobile-first responsive design |
| ADR-FE-10 | Frontend types mirror the API contract |
| ADR-FE-11 | Charts only where they add value; configuration never hard-coded |
| ADR-FE-12 | Error UX maps the API error contract |

## Stage 07

Security and business-rule decisions (ADR-SEC-01 through ADR-SEC-12): minimal JWT access tokens,
hash-persisted refresh sessions with family rotation and reuse detection, Argon2id password hashing,
server-side RBAC with reusable middleware and data-scope checks, company-supervisor organization
isolation, IDOR prevention (404 hides existence), magic-link evaluation security, opaque QR
verification, private document access rules, append-only audit logging, offline sync idempotency, and
configurable (never hard-coded) business rules. Full records in
[docs/security-decisions.md](/docs/security-decisions.md). Security specification documents in
[docs/security/](/docs/security).

| ADR | Decision |
| --- | -------- |
| ADR-SEC-01 | JWT access-token architecture |
| ADR-SEC-02 | Refresh-token storage and rotation |
| ADR-SEC-03 | Password hashing with Argon2 |
| ADR-SEC-04 | Server-side RBAC and data-scope authorization |
| ADR-SEC-05 | Company supervisor organization isolation |
| ADR-SEC-06 | IDOR prevention |
| ADR-SEC-07 | Magic-link evaluation security |
| ADR-SEC-08 | Public QR verification security |
| ADR-SEC-09 | Private document access |
| ADR-SEC-10 | Audit/security logging |
| ADR-SEC-11 | Offline synchronization/idempotency security |
| ADR-SEC-12 | Configurable business rules |
