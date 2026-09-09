# UIMMS Architecture Decision Records (ADR-ARCH)

Stage 03 — System Architecture & Technical Design.

Each ADR records: **Context**, **Decision**, **Reason**, **Consequences**. These are
architectural decisions for how UIMMS will be built. Implementation happens in later stages.

---

## ADR-ARCH-01: React + Node/Express Layered Client-Server Architecture

- **Context:** UIMMS needs a maintainable web application for multiple roles (student,
  supervisors, coordinator, HOD) plus an API used by company supervisors and public verifiers.
- **Decision:** A layered client-server architecture: a React single-page application
  consuming a Node.js + Express REST API. The backend is organized in layers
  (routes → controllers → services → Prisma → MySQL) with thin controllers and
  business rules in services.
- **Reason:** Clear separation of concerns; the frontend and multiple external consumers
  share one backend; domain logic is testable and reusable.
- **Consequences:** All critical business rules live in server services (never trusted from
  the browser). Controllers stay thin. This matches the existing Stage 01 Express setup.

## ADR-ARCH-02: REST API Versioned Under `/api/v1`

- **Context:** Multiple consumer versions and evolving endpoints must not break clients.
- **Decision:** All business APIs are versioned under `/api/v1` (e.g.
  `/api/v1/auth/login`, `/api/v1/placements`). No unversioned business endpoints.
- **Reason:** Backward-compatible evolution; the Stage 01 router already mounts `/api` → `/v1`.
- **Consequences:** New breaking features introduce a new version explicitly. URL paths and
  versioning are part of the API contract.

## ADR-ARCH-03: Modular Domain-Based Backend

- **Context:** A single monolithic controller/service would be unmaintainable across the many
  internship domains.
- **Decision:** Backend code is organized by business domain module (auth, users, roles,
  departments, students, organizations, placements, supervisor-assignments, logbook,
  documents, evaluations, defense, final-results, notifications, audit, etc.). Each module
  owns its routes, controller, service, and validators.
- **Reason:** Cohesion per business area; bounded responsibilities; parallel work.
- **Consequences:** No cross-module business logic leakage; module boundaries are documented
  (§5 of architecture.md) and mirrored during implementation.

## ADR-ARCH-04: Prisma as the Database Access Layer

- **Context:** Database access must be uniform, typed, and migration-managed.
- **Decision:** Prisma is the main data-access layer for MySQL. One shared `PrismaClient`
  instance is provided through the centralized `getPrisma()` accessor
  (`server/src/config/db.js`). Raw SQL is avoided unless documented.
- **Reason:** Prisma already configured (Stage 01); provides schema-as-code, migrations,
  relation safety. Single accessor avoids connection/resource leaks.
- **Consequences:** Schema changes require Prisma migrations; complex analytical queries may
  later justify `$queryRaw` with a documented reason.

## ADR-ARCH-05: JWT Authentication

- **Context:** UIMMS requires authenticated accounts for students, academic supervisors,
  coordinator, HOD, and registered company supervisors, with expiration and refresh.
- **Decision:** Authentication uses JWT access tokens with a refresh strategy. Passwords are
  hashed with a strong algorithm (bcrypt/Argon2); secrets come from environment variables;
  `User.isActive` supports account activation/deactivation. Login/logout/password-reset
  flows are implemented in a later stage.
- **Reason:** Stateless, horizontally scalable authentication; standard JWT ecosystem.
- **Consequences:** Token expiry/refresh and revocation policy must be managed; tokens are
  never stored in business tables; secrets never committed.

## ADR-ARCH-06: Zod for Request Validation

- **Context:** Backend must validate every request authoritatively — not rely on the frontend.
- **Decision:** Zod schemas validate body, query, route parameters, and relevant headers.
  Validation runs in middleware **before** controllers/services.
- **Reason:** Compiled-validation safety, shared-documentation potential, clear error output
  aligned with the central `AppError`/response shape.
- **Consequences:** Domain validators live under `server/src/validators`; every endpoint
  pairs with a schema; validation errors return a structured 4xx response.

## ADR-ARCH-07: Persistent Organization Model

- **Context:** One organization (e.g. ABD Software) may host students across years and
  multiple departments; it must not be duplicated per year/department.
- **Decision:** `Organization` is a single persistent record (`isActive`/`isVerified`);
  year-specific data lives in related records (opportunities, placements, documents).
- **Reason:** Avoids duplicate/merged company records and preserves history.
- **Consequences:** Company lookup is stable across years; placement holds the year linkage.

## ADR-ARCH-08: Persistent Company Supervisor Model

- **Context:** The same company supervisor can supervise students across multiple years and
  departments; a supervisor who leaves must not have their history destroyed.
- **Decision:** `CompanySupervisorProfile` is persistent and linked to a `User` + `Organization`
  (not to a placement/year). Leaving sets `isActive = false`; historical placements and
  evaluations remain. One organization supports many supervisors (one primary).
- **Reason:** Reflects the confirmed business rule; keeps historical data valid.
- **Consequences:** Authorization for company supervisors is based on their profile + the
  placements they supervise; no per-student account duplication.

## ADR-ARCH-09: Configurable Evaluation and Grading

- **Context:** The university rubric and grading weights are not finalized; hard-coding them
  would be wrong (e.g. Company 40% / Academic 20% / Defense 40% are not confirmed).
- **Decision:** Evaluation templates/criteria (`EvaluationTemplate`, `EvaluationCriterion`)
  and grade weights (`GradeConfiguration`) are data-driven and configurable. Final result
  calculation reads the active `GradeConfiguration`.
- **Reason:** University policy is configurable, not a permanent technical constant.
- **Consequences:** Rubric changes are data changes, not code changes; seed values are
  placeholders pending confirmation.

## ADR-ARCH-10: Offline-First Student Logbook Architecture

- **Context:** Students may log daily activities with unreliable internet.
- **Decision:** The student logbook uses a PWA architecture: local IndexedDB scratch/queue,
  a sync queue, and the server as source of truth. Stable client-generated identifiers
  guarantee idempotency (no duplicate inserts on reconnect). Offline data never bypasses
  server validation/authorization.
- **Reason:** Meets the confirmed offline requirement for the logbook without weakening
  server authority.
- **Consequences:** A dedicated sync service and duplicate/conflict strategy are implemented
  in the PWA stage; server IDs remain canonical.

## ADR-ARCH-11: Abstracted Notification Providers

- **Context:** Notifications may use in-app, email, and (optionally) SMS delivery;
  providers should be swappable and optional.
- **Decision:** `NotificationService` delegates to providers (InApp, Email, SMS). Provider
  availability is configurable; failures are logged and the notification record preserved;
  other channels keep working when one provider is down.
- **Reason:** Avoids provider-specific code scattered in controllers; resilient to outages.
- **Consequences:** Email/SMS code lives behind `EmailService`/`SmsService`; exact providers
  selected later.

## ADR-ARCH-12: Abstracted File Storage

- **Context:** Documents (letters, reports, agreements) must be stored securely without
  locking business logic to one storage implementation.
- **Decision:** `DocumentService` uses a `StorageProvider` interface (local storage now;
  cloud/object storage later). The DB stores metadata + a controlled file reference only.
  Safe internal names are generated; arbitrary filesystem paths are never exposed.
- **Reason:** Keeps storage swappable and satisfies file-security requirements.
- **Consequences:** Upload logic validates type/size/name and writes through the provider;
  access control for private documents is server-side.

## ADR-ARCH-13: Public QR Document Verification

- **Context:** Support letters embed a QR code for verification; a public verifier should
  not need a university account, and no sensitive student information should be exposed.
- **Decision:** `SupportLetter` stores a unique `qrToken`/`letterNumber`. A public
  verification endpoint responds with authenticity/status only. QR generation and the
  endpoint are implemented in a later stage.
- **Reason:** Confirmed requirement for verifiable support letters; already modeled in Stage 02.
- **Consequences:** Public endpoint is rate-limited; the response payload is minimal and
  contains no student personal data.

## ADR-ARCH-14: Centralized Authorization on the Backend

- **Context:** Authorization must be reliable across roles (student, company supervisor,
  academic supervisor, coordinator, HOD) and resource ownership.
- **Decision:** All authorization is enforced server-side (JWT → RBAC/permission → ownership
  checks). Frontend route guards/hidden buttons are UX only, never the security boundary.
  Company supervisors are scoped via profile → organization → placement; academic
  supervisors via `SupervisorAssignment`; students via their own records.
- **Reason:** The frontend cannot be trusted; server checks confirm ownership using the
  database relationships.
- **Consequences:** Every protected resource performs role + ownership verification;
  endpoint-level permission matrix is finalized in Stage 07.

---

## Decision Status Legend

- **Accepted** — adopted for Stage 03+ implementation.
- **Deferred implementation** — design accepted; code lands in a later stage.
- **Configurable** — values/providers are configuration, not hard-coded constants.
- **Needs university confirmation** — applied as configurable until the university decides.

Cross-reference: database-level ADRs (ADR-0004..0018) are recorded in
[docs/database-decisions.md](/docs/database-decisions.md). The full decision index lives in
[docs/decisions/README.md](/docs/decisions/README.md).