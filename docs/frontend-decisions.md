# UIMMS Frontend Decision Records (ADR-FE)

Stage 06 — Frontend Architecture & UI/UX Specification.

Each ADR: **Context · Decision · Rationale · Consequences**. Only important architectural
decisions are recorded — trivial CSS decisions are deliberately excluded (§76).

Related ADR sets: [architecture-decisions.md](/docs/architecture-decisions.md) (ADR-ARCH-01..14),
[api-decisions.md](/docs/api-decisions.md) (ADR-API-01..10),
[database-decisions.md](/docs/database-decisions.md) (ADR-0004..0018, ADR-DB-01..04).

---

## ADR-FE-01: Feature-Oriented React Structure

- **Context:** A component-dumping-ground structure does not scale to ~98-route application
  with five roles and many domains.
- **Decision:** Organize `client/src` by business domain under `features/` (auth, dashboard,
  students, organizations, company-supervisors, opportunities, placement-requests, placements,
  support-letters, supervisor-assignments, logbook, weekly-reports, attendance,
  supervision-visits, documents, final-reports, evaluations, defense, grades, notifications),
  each with its own pages/components/hooks/api/schemas/types. Cross-cutting code stays in
  shared folders (`components/`, `services/`, `stores/`, `hooks/`, `utils/`, `schemas/`,
  `types/`, `app/`, `pages/`).
- **Rationale:** Matches the Stage 03 architecture (§3); keeps feature logic close; avoids one
  giant `components/` directory.
- **Consequences:** Final structure documented ([README.md](/docs/frontend/README.md));
  minor adjustments allowed if a stage requires, but the feature-first rule stands.

## ADR-FE-02: Client Route Protection Is UX-Only; Backend Is Authoritative

- **Context:** The system spans 5 roles and sensitive owned resources.
- **Decision:** React Router guards (AuthGuard, RoleGuard, resource scope) protect routes and
  hide unauthorized actions, and role areas are lazy-loaded. Frontend authorization is
  **never** a security boundary — backend authorization from
  [authorization.md](/docs/api/authorization.md) remains authoritative.
- **Rationale:** Prevent accidental exposure and improve usability without weakening security
  (ADR-ARCH-14).
- **Consequences:** Guards return `/unauthorized` or a generic 404 (no existence leak) on
  failure; every protected path also requires the backend to enforce scope.

## ADR-FE-03: Zustand for Global Client State Only

- **Context:** Stage 01 shipped Zustand; the app must avoid state chaos.
- **Decision:** Zustand holds only **client-side** global state: auth, UI, notifications, and
  offline-sync. Server/API data is fetched per screen via feature hooks/services and is not
  dumped into global stores.
- **Rationale:** Simplifies debugging, avoids stale global caches, aligns with Stage 03 state
  rules. No additional state-management library is introduced (§55).
- **Consequences:** Stores stay small and per-domain (see
  [state-management.md](/docs/frontend/state-management.md)).

## ADR-FE-04: Centralized Axios Service Layer

- **Context:** Raw Axios scattered across components causes duplicated token/error handling.
- **Decision:** All HTTP goes through `services/apiClient.js` (base URL, authorization header,
  single-flight silent refresh on 401, retry once, typed error normalization) plus domain API
  modules (`authApi`, `organizationApi`, `placementApi`, etc.). Components never call axios
  directly.
- **Rationale:** Consistent contracts, one place for token/error logic, easier testing
  (ADR-ARCH-03).
- **Consequences:** Detailed design in [api-integration.md](/docs/frontend/api-integration.md);
  the Stage 01 `services/api.js` evolves into `apiClient.js`.

## ADR-FE-05: Server State vs Global State Separation

- **Context:** Relying on a single store for API data causes bloat and stale data.
- **Decision:** Separate "server/API data" from "global client state". Only
  auth/session, UI, notifications, and sync status are global; API data is component-scope
  unless genuinely shared. Shared cached data is documented per case.
- **Rationale:** Clarity, correctness, smaller stores (§55).
- **Consequences:** Feature hooks are the primary data-access API for screens.

## ADR-FE-06: PWA Architecture for the Offline Logbook

- **Context:** Students may have unreliable internet for the logbook
  (ADR-ARCH-10, [architecture.md](/docs/architecture.md) §12).
- **Decision:** Design an installable PWA: manifest, versioned service worker, precached app
  shell, network-first for API with offline fallback caches, background sync where supported,
  and a visible sync-status indicator. Scope of full offline authoring is the **student
  logbook**; the shell still opens offline.
- **Rationale:** The product explicitly requires offline log-entry creation/sync.
- **Consequences:** Not implemented here — [pwa.md](/docs/frontend/pwa.md) is the design
  contract; work happens in the PWA/offline stage.

## ADR-FE-07: IndexedDB Is a Sync Queue/Cache, Not an Authoritative Database

- **Context:** Offline logical-clone temptation.
- **Decision:** IndexedDB stores only: pending activities, sync queue, sync attempts,
  client-generated-ID ↔ server-ID mapping, and sync metadata. **The server database remains
  authoritative**; offline data passes server validation/authorization on sync.
- **Rationale:** Prevents a duplicate authoritative database and split-brain data (ADR-API-05,
  ADR-ARCH-10).
- **Consequences:** Offline entries are never presented as server-confirmed until SYNCED
  ([pwa.md](/docs/frontend/pwa.md) §3).

## ADR-FE-08: Reusable, Role-Independent Component System with Consistent Status Badges

- **Context:** Five roles share tables, forms, badges, dialogs, and states.
- **Decision:** A shared component inventory (`components/`) that is role-independent where
  possible (ADR-FE-08 applies to Table/Forms/Badges/Timeline/etc.). A single `STATUS_META` map
  drives badges from the **actual schema enums**; appearance is identical across the app and
  never color-only (accessibility).
- **Rationale:** Consistency (§49), accessibility (§54), and less duplication.
- **Consequences:** Component catalog and badge rules in
  [components.md](/docs/frontend/components.md).

## ADR-FE-09: Mobile-First Responsive Design

- **Context:** Students, company supervisors, logbook, and evaluation are high-mobile-use.
- **Decision:** Mobile-first Tailwind layouts; authentic layout provides sidebar/top nav on
  desktop and drawer/bottom navigation on mobile; tables transform to cards where practical.
- **Rationale:** The product must work on mobile (ADR-ARCH-01); no desktop-only interfaces.
- **Consequences:** Responsive considerations are mandatory per page (route catalog).

## ADR-FE-10: Frontend Types Mirror the API Contract

- **Context:** Pages must not invent fields or endpoints.
- **Decision:** Frontend types derive from `docs/api/endpoints.md` and `schema.prisma`
  (PAYLOAD → TYPES → UI). When the API changes, types update first. Unknown/missing fields are
  never silently guessed. Enums use schema values verbatim.
- **Rationale:** Keeps UI honest; prevents drift (§70, §77–§79, ADR-API contracts).
- **Consequences:** Consistency checks in [api-integration.md](/docs/frontend/api-integration.md).

## ADR-FE-11: Charts Only Where They Add Value; Configuration Never Hard-Coded

- **Context:** Analytics should inform, not decorate (§61, §73, §74).
- **Decision:** Recharts is used only on coordinator/HOD analytics surfaces (placement status,
  department rates, organization distribution, supervisor workload, completion, grades), each
  chart within a `ChartCard` with a textual summary. Grade weights (e.g. the 40/20/40 seed) and
  workload limits are read from configuration/API — never hard-coded in UI or chart logic.
- **Rationale:** Avoids decorative charts and hard-coded institutional rules.
- **Consequences:** Recharts is installed/loaded with the analytics chunks only (ADR-FE-02);
  charts always have accessible textual summaries.

## ADR-FE-12: Error UX Maps the API Error Contract

- **Context:** The API defines a strict error envelope
  ([errors.md](/docs/api/errors.md)).
- **Decision:** Errors normalize to typed `ApiError` and render user-friendly states (network,
  validation→inline fields, 401→one refresh+session-expired, 403, 404 generic, 409 conflict
  with action, 429, 500). **Never display raw server stack traces.**
- **Rationale:** Consistent, safe, cult-neutral error behavior (§51).
- **Consequences:** Error-state mapping in [components.md](/docs/frontend/components.md) §4 and
  [api-integration.md](/docs/frontend/api-integration.md) §1.3.