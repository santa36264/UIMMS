# UIMMS Frontend Architecture & UI/UX Specification

Stage 06 — Frontend Architecture & UI/UX Specification.

This is a **design and specification** stage. It defines how the React frontend will be built
and how it will look and behave. No complete frontend, authentication, PWA, IndexedDB,
dashboards, or workflows are implemented in this stage.

Related documents:

- [Frontend Routes & Route Catalog](/docs/frontend/routes.md) — layouts, guards, full route catalog.
- [Role Navigation & Matrix](/docs/frontend/role-navigation.md) — per-role areas and feature/role permissions.
- [Component Design System](/docs/frontend/components.md) — reusable components, status badges, states.
- [State Management](/docs/frontend/state-management.md) — Zustand store design (client state only).
- [API Integration](/docs/frontend/api-integration.md) — Axios service layer, types, consistency checks.
- [PWA & Offline](/docs/frontend/pwa.md) — service worker, IndexedDB, offline logbook UX.
- [UI/UX Guidelines](/docs/frontend/ui-ux.md) — principles, responsive, accessibility, security, performance.
- [Frontend Decisions](/docs/frontend-decisions.md) — ADR-FE-01..12.

Source of truth for every page, component, and API dependency:

- [API Spec](/docs/api/README.md), [Endpoint Catalog](/docs/api/endpoints.md),
  [Authorization](/docs/api/authorization.md), [Authentication](/docs/api/authentication.md),
  [Workflows](/docs/api/workflows.md), [Errors](/docs/api/errors.md),
  [Pagination](/docs/api/pagination.md), [File Uploads](/docs/api/file-uploads.md).
- [Database Schema](/server/prisma/schema.prisma) (enums, models).
- [Architecture](/docs/architecture.md) and [Component Diagram](/docs/component-diagram.md).

---

## 1. Technology

The frontend uses the mandated stack, and no additional frameworks:

| Concern | Technology | Status |
| ------- | ---------- | ------ |
| UI framework | React 18 (Vite build) | present (Stage 01) |
| Routing | React Router (`react-router-dom` v6, `createBrowserRouter`) | present (Stage 01) |
| Global client state | Zustand | present (Stage 01) |
| HTTP client | Axios (centralized service layer) | present (Stage 01, `services/api.js`) |
| Styling | Tailwind CSS | present (Stage 01) |
| Charts | Recharts | **not yet installed** — design only (ADR-FE-11) |
| PWA | Web App Manifest + Service Worker | **not yet installed** — design only (ADR-FE-06) |
| Offline storage | IndexedDB | **not yet installed** — design only (ADR-FE-07) |

During implementation the existing `client/package.json` gains only the missing dependencies
(Recharts, PWA tooling). No other state-management or UI-framework libraries are introduced
(ADR-FE-01, ADR-FE-03).

## 2. Feature-Oriented React Architecture

The frontend is organized **by business domain**, keeping cross-cutting application code in
shared folders. This is the final decision (ADR-FE-01). The Stage 01 scaffold folders
(`routes`, `services`, `stores`, `components`, `hooks`, `utils`, `pages`, `layouts`,
`App.jsx`, `main.jsx`) remain the shared foundation; domain code lands under `features/`.

```
client/src/
  main.jsx                 App entry (StrictMode)
  index.css                Tailwind + base styles

  app/
    router/                Route tree + route guards (role/protected/public)
    providers/             AppProviders (error boundary, auth provider, notification provider, layout)
    layouts/               AuthenticatedLayout (module), PublicLayout (module)

  components/              Role-independent, reusable UI
    ui/Button, Input, Select, Textarea, Modal, Dialog, Badge, Card,
       Pagination, SearchBar, FilterPanel, DatePicker, FileUpload,
       EmptyState, ErrorState, LoadingState, Skeleton, ProgressBar, StatCard
    forms/FormField, FormSection, RequiredIndicator, SubmitButton
    tables/DataTable, TableCard (mobile card layout)
    charts/ChartCard, DonutChart, BarChart, LineChart (Recharts wrappers)
    feedback/Toast, ConfirmDialog, InlineAlert, ActionFeedback, OfflineBanner

  features/                One folder per business domain (see below)
    auth/                  login, session, logout
    dashboard/             role dashboards (student, company-supervisor, academic-supervisor, coordinator, hod)
    students/              own profile / student-facing records
    organizations/         directory, company supervisor account views
    company-supervisors/   supervisor dashboard, students, reviews, evaluations
    opportunities/         internship opportunity directory
    placement-requests/    request list + form + history
    placements/            placement lifecycle, timeline, status history, detail
    support-letters/       letter status + public verification
    supervisor-assignments/ propose / approve / reassign
    logbook/               daily activities (+ offline) and weekly progress
    weekly-reports/        list, detail, create, submit
    attendance/
    supervision-visits/
    documents/             uploads, downloads, verification status
    final-reports/
    evaluations/           company + academic evaluations
    defense/               sessions, panel, scores
    grades/                final results + grade configuration
    notifications/         notification center
  pages/                   Route-level screens (thin wrappers over feature views)
  stores/                  Zustand stores by domain (auth, ui, notifications, sync)
  services/                Domain API modules (apiClient + authApi, organizationApi, placementApi, ...)
  hooks/                   Shared hooks (useDebounce, useQueryParams, useToggle, ...)
  utils/                   formatting, date helpers, constants (enums from API/schema)
  schemas/                 Client validation schemas mirroring API contracts (e.g. Zod)
  types/                   Shared frontend types derived from the API contract
  pwa/                     Callbacks, sync queue worker wiring (future implementation)
  assets/                  Static assets
```

Each feature module keeps **its own logic close to it** (ADR-FE-01):

```
features/placements/
  pages/PlacementListPage.jsx, PlacementDetailPage.jsx
  components/PlacementTimeline.jsx, PlacementStatusBadge.jsx, PlacementFilters.jsx
  hooks/usePlacements.js, usePlacement.js, usePlacementStatus()...
  placementApi.js          (or imports from services/placementApi.js)
  placementSchemas.js      (validation mirroring the API contract)
  types.js                 (Placement, PlacementListItem, StatusTransition, ...)
```

Consistent with Stage 03 (`docs/architecture.md` §3), code is **not** dumped into one
`components/` directory.

## 3. Application Layout

Global structure (§5 of the spec):

```
App
 ├── Router (lazy role areas)
 ├── Authentication Provider/State (auth store — shared session)
 ├── Notification System (toast + notification store)
 └── Application Layout
       ├── AuthenticatedLayout
       │     ├── Sidebar (role-aware)
       │     ├── Top Navigation (role-aware + user menu)
       │     ├── Breadcrumbs
       │     ├── Page Content (scrollable)
       │     └── Responsive Mobile Navigation (bottom nav / drawer)
       └── PublicLayout
             ├── Public Header
             └── Public Content
```

Which pages use which layout:

| Layout | Pages |
| ------ | ----- |
| `PublicLayout` | `/login`, `/forgot-password`, `/reset-password` (future) — public header + centered content |
| Minimal public layout | `/verify/support-letters/:code` (public verification), `/evaluate/company/:token` (magic-link evaluation) — no full app chrome, minimal external navigation |
| `AuthenticatedLayout` (role-aware sidebar) | all `/student/*`, `/company-supervisor/*`, `/academic-supervisor/*`, `/coordinator/*`, `/hod/*`, `/notifications`, `/profile`, `/unauthorized` |
| Root | `/` redirects to the role's default page (or `/login`) |
| None | 404 (`NotFoundPage`) |

## 4. Role-Based Application Areas

UIMMS has five operational roles. The frontend is **one application** with role-aware
routing and navigation — **not** five separate React applications (§6):

| Role | Route base | Sidebar identity |
| ---- | ---------- | ---------------- |
| Student | `/student/*` | My Internship |
| Company Supervisor | `/company-supervisor/*` | Supervision |
| Academic Supervisor | `/academic-supervisor/*` | My Students |
| Internship Coordinator | `/coordinator/*` | Management |
| HOD | `/hod/*` | Department |

Role routing is implemented with route guards (§8 of [routes.md](/docs/frontend/routes.md)).
Guards verify **authenticated user + role + resource ownership/scope** on the client, but this
is UX only — the backend authorization from [authorization.md](/docs/api/authorization.md)
remains authoritative (ADR-FE-02).

## 5. Feature Coverage by Role (summary)

- **Student** (§9–§21): dashboard, my placement + timeline, find organization, placement
  requests (with history), support letter, logbook (offline-first), weekly reports, attendance,
  documents, final report, evaluation status, notifications, profile.
- **Company Supervisor** (§22–§27): dashboard, supervised students (with search/filters),
  student detail (supervision-only information), weekly review, company evaluation,
  secure token-based evaluation view.
- **Academic Supervisor** (§28–§32): dashboard, assigned students, student detail (full
  progress sections), supervision visits, academic evaluation.
- **Coordinator** (§33–§39): dashboard with charts, organization management, placement
  management, placement-request review, supervisor assignment proposal + reassignment,
  monitoring screens, defense, final results, grade configuration.
- **HOD** (§40–§42): department dashboard, supervisor-assignment approvals, final-result
  approvals, department analytics.

See [role-navigation.md](/docs/frontend/role-navigation.md) for the full matrix and nav trees.

## 6. Consistency Rules

Everything in the frontend spec is cross-checked against the API contract and schema:

1. **No invented endpoints** — every page's API dependencies exist in
   [endpoints.md](/docs/api/endpoints.md) (checked in [api-integration.md](/docs/frontend/api-integration.md)).
2. **No invented entities/fields** — frontend types mirror the API/schema
   ([types & API contract](/docs/frontend/api-integration.md#types-and-api-contract)).
3. **No conflicting statuses** — status badges render only actual enum values
   (see [components.md](/docs/frontend/components.md)).
4. **Business rules** (placement/request/evaluation/report/defense/result states) come from
   [workflows.md](/docs/api/workflows.md), never invented client-side.
5. **`NEEDS UNIVERSITY CONFIRMATION`** items (grade weights, final approval authority,
   workload limits) are shown as configured/pending, never hard-coded in the UI.
   The 40/20/40 seed is never displayed as a fixed rule (ADR-FE-11).

## 7. Status Conventions (shared with prior stages)

- `CONFIRMED` — required behavior.
- `CONFIGURABLE` — value that must be configurable; the UI reads configuration.
- `NEEDS UNIVERSITY CONFIRMATION` — pending rule; the UI surfaces it as pending.
- `LATER` — implementation deferred; Stage 06 only specifies the design.