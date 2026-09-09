# UIMMS Component Design System

Stage 06 — Frontend Architecture & UI/UX Specification.

This document defines the reusable component system (§68), the consistent status visualization
system (§49), and the shared behaviors for loading, error, empty states (§50–§52), forms (§48),
tables (§47), search (§46), confirmation dialogs (§64), unsaved-changes protection (§65),
document interaction (§63), and the placement timeline (§14).

Components are **role-independent and reusable where possible** (ADR-FE-08). All status
appearances render only the actual enum values from the schema/API — never invented states.

---

## 1. Component Inventory

Shared components live in `client/src/components/` (subfolders `ui/`, `forms/`, `tables/`,
`charts/`, `feedback/`). Each is typed, documented, and style-composed with Tailwind utilities.

| Component | Scope | Notes |
| --------- | ----- | ----- |
| `Button` | ui | Variants: primary, secondary, danger, ghost; sizes; loading state; disabled-while-pending |
| `Input` | ui | Label, required indicator, inline error, `aria-describedby`, focus ring |
| `Select` | ui | Native select (accessible, mobile-friendly); label + error like Input |
| `Textarea` | ui | Same conventions; used for logbook/reflection/evaluation comments |
| `Modal` / `Dialog` | ui | Accessible dialog (`role="dialog"`, focus trap, Esc close, `aria-modal`); confirmations use Dialog + details |
| `Badge` | ui | Status badges (see §2); color + icon, never color-only |
| `Card` | ui | Surface for summary info; `StatCard` variant for dashboards |
| `Table` / `DataTable` | tables | Pagination, sorting, filtering, row actions, loading/empty/error states, responsive card transform |
| `Pagination` | ui | Page/limit controls; respects API `meta` |
| `SearchBar` | ui | Debounced input with clear action (§5) |
| `FilterPanel` | ui | Resource-specific filters; collapsible on mobile |
| `DatePicker` | ui | Date input with validation; no external heavy library required (native + helper) |
| `FileUpload` | ui | Pre-upload MIME/size checks per [file-uploads.md](/docs/api/file-uploads.md); upload status |
| `EmptyState` | feedback/ui | Friendly message + optional action + icon |
| `ErrorState` | feedback/ui | Friendly message + retry — never raw stack traces |
| `LoadingState` / `Skeleton` | feedback/ui | Initial/refreshing/loading-more skeletons; no blank screens |
| `Timeline` | ui | Vertical/horizontal steps; used for placement status history (§7) |
| `ProgressBar` | ui | Placement/progress indicators |
| `StatCard` | ui | Dashboard metric card (label, value, delta, link) |
| `ChartCard` | charts | Recharts wrapper + title + textual summary (ADR-FE-11) |
| `NotificationItem` | feedback | Individual notification with type icon, timestamp, read state, navigation |
| `Toast` / `InlineAlert` | feedback | Success/error/info feedback near action and app-level |
| `ConfirmDialog` | feedback | Destructive/important-action confirmation (§9) |
| `OfflineBanner` | feedback | ONLINE/OFFLINE/SYNCING/SYNCED/SYNC ERROR indicator (logbook) |
| `Breadcrumbs` | app/layout | Navigation path; auto-generated from route metadata |
| `Sidebar` / `TopNav` / `MobileNav` | app/layout | Role-aware navigation (§ role-navigation.md) |

## 2. Status Badge System

A single `StatusBadge` renders any status. Appearance is **consistent across the application**
and always derived from the real enum values (§49). Meaning is communicated with color **and**
an icon/label — accessibility requires not relying on color alone (§54).

### Placement status (`PlacementStatus`)

| Status | Style | Icon/semantics |
| ------ | ----- | -------------- |
| `DRAFT` | neutral | draft |
| `REQUESTED` | blue | submitted |
| `UNDER_REVIEW` | amber | in review |
| `APPROVED` | green | approved |
| `LETTER_GENERATED` | green | letter issued |
| `COMPANY_ACCEPTED` | green | accepted by company |
| `ACTIVE` | emerald | active/pulse |
| `COMPLETED` | gray/green | completed |
| `REJECTED` | red | rejected |
| `CANCELLED` | gray | cancelled |
| `TRANSFERRED` | violet | transferred |
| `WITHDRAWN` | gray | withdrawn |
| `FAILED` | red | failed |

### Other status families (all from schema enums)

- `PlacementRequestStatus`: `DRAFT, SUBMITTED, UNDER_REVIEW, APPROVED, REJECTED, CANCELLED`
  (same visual grammar as placement).
- `SupervisorAssignmentStatus`: `PROPOSED` (amber), `APPROVED` (green), `REJECTED` (red), `CANCELLED` (gray).
- `DailyActivityStatus`: `DRAFT, SUBMITTED, REVIEWED, APPROVED, REJECTED`.
- `AttendanceStatus`: `PRESENT` (green), `ABSENT` (red), `LATE` (amber), `EXCUSED` (gray).
- `VisitType`: `PHYSICAL, PHONE, ONLINE, OTHER` (neutral/info badges).
- `DocumentStatus`: `UPLOADED` (blue), `PENDING_REVIEW` (amber), `VERIFIED` (green), `REJECTED` (red).
- `EvaluationStatus`: `DRAFT, SUBMITTED, REVIEWED, PUBLISHED`.
- `FinalReportStatus`: `DRAFT, SUBMITTED, UNDER_REVIEW, APPROVED, REVISION_REQUIRED, REJECTED`
  (`REVISION_REQUIRED` = amber with a clear feedback call-to-action).
- `DefenseSessionStatus`: `SCHEDULED, IN_PROGRESS, COMPLETED, CANCELLED`.
- `FinalResultStatus`: `DRAFT, CALCULATED, APPROVED, PUBLISHED`.
- `OrganizationType`: `COMPANY, NGO, GOVERNMENT, OTHER` (neutral).
- `AcademicLevel`: `YEAR_1..YEAR_5` (neutral).
- `PlacementSource`: `OPPORTUNITY` (blue), `STUDENT_FOUND` (violet) — used to distinguish
  university-listed vs student-found organizations (§11).

The badge component is fed by a single `STATUS_META` map kept in `utils/constants.js`, with
every key verified against the schema enums. Unknown values fall back to a neutral badge and
are never rendered as "invented" states (business-rule consistency, §79).

## 3. Loading States

Every API-driven screen defines its loading behavior (§50):

| Situation | Behavior |
| --------- | -------- |
| Initial load | `Skeleton` matching the layout (table rows, cards, chart area) — no blank screens |
| Refresh (pull/refetch) | Subtle top progress or shimmer; keep content visible |
| Submitting | Disable submit button + inline spinner; prevent double submit (§10) |
| Loading more | Row-append spinner in tables; disabled pagination next |
| Background sync | `OfflineBanner`/toast shows SYNCING (logbook) while user continues |

Rule: never render the "empty state" while still loading (a skeleton is not an empty state).

## 4. Error States

User-friendly mapping of [errors.md](/docs/api/errors.md) (§51):

| API/UI situation | UI presentation |
| ---------------- | --------------- |
| Network error (`ECONNABORTED`, no response) | Offline/network banner + retry; queued local work is preserved (logbook) |
| Validation error (`422 VALIDATION_ERROR`) | Inline field errors on the form; field errors from server `errors` array; focus first invalid field |
| Authorization (`401`) | Single silent refresh + retry; if refresh fails → session-expired dialog → `/login` |
| Forbidden (`403`) | Friendly "You don't have permission" + optional `/unauthorized` |
| Not found (`404`) | "Record not found or you do not have access" (no existence leak) |
| Conflict (`409`) | Controlled conflict message (duplicate weekly report, duplicate attendance, duplicate support letter) + action to view existing record |
| Server error (`500`) | Generic "Something went wrong. Please try again." + retry; app-level error boundary |
| Offline | `OfflineBanner`; mutating actions show queue state, not success |
| Rate limited (`429`) | "Too many attempts — try again shortly" with countdown where practical |

Never display raw server stack traces (ADR-FE-12). The error boundary catches render errors and
offers a reload instead of a white screen.

## 5. Search & Filter UX

A reusable `SearchBar` + `FilterPanel` pattern (§46):

- Debounced search (≈300 ms) for server-side `search` params.
- Filters are **resource-specific** (per endpoint catalog params), not a one-size-fits-all set.
- Query params live in the URL (`useSearchParams`) so filters survive refresh and sharing.
- Pagination state is preserved while filtering.
- Loading state shown during refetch.
- Empty state shown with a clear-filters action.
- "Clear filters" resets the param set.

Examples: organizations search by name/city/type; placements by status/year/dept/org/dates;
company-supervisor students by department/year/status.

## 6. Data Table Design

`DataTable` provides (§47): pagination (page/limit + `meta`), sortable columns (sort allowlist
from the API sortBy), filters, row actions, loading skeleton, empty state, error state, and
responsive behavior.

Mobile behavior: tables transform into **cards** (or horizontally scroll when cards aren't
practical, e.g. defense scores). A `TableCard` renderer derives card fields from the column
definition. Row actions become bottom action bars.

## 7. Placement Timeline

`Timeline` component renders the actual placement journey (§14) using real status/history data
(`GET /placements/:id/status-history`) — never invented steps:

```
Request submitted → Coordinator review → Approved → Support letter generated →
Company accepted → Supervisor assigned → Internship active → Completed → Defense → Final result
```

Each step maps to a real status/history event (or documented derivation, e.g. "Defense" and
"Final result" render when defense/final-result records exist for the placement). If a step has
no data yet it is shown as upcoming (pending), not as a fake completed event.

## 8. Forms

`FormField`/`FormSection` conventions (§48):

- Visible `label`, required indicator (`*`), inline errors, `aria-invalid`,
  `aria-describedby` linking the error.
- Client schema validation mirrors the API contract (see [api-integration.md](/docs/frontend/api-integration.md));
  backend remains authoritative — client validation is convenience, not security.
- Submit buttons show loading and are disabled while processing.
- Success feedback (toast/inline) and error feedback with server field mapping.
- Multi-field forms group into `FormSection` cards.

Long forms that matter (final report, evaluations, long logbook entries) enable the
**unsaved-changes guard** (§11): navigating away triggers a confirm dialog; local drafts are
preserved where supported (final report draft, offline logbook).

## 9. Confirmation Dialogs

`ConfirmDialog` for destructive or important actions only (§64) — never for harmless navigation:

- reject placement request
- cancel/withdraw a placement or request
- deactivate a company supervisor
- reassign supervisor
- submit evaluation (final submit)
- submit final report
- approve final result
- generate support letter (informational confirm)

Each dialog states the action, consequence, and optional reason field (e.g. rejection reason).

## 10. Document Interaction

Secure document UX (§63) distinguishes **view / download / upload / pending review /
approved / rejected** with clear status indicators. The frontend **never assumes a document URL
is publicly accessible** — every view/download goes through authorized API calls
(`GET /documents/:id`). Backend remains the security authority. Uploads respect the file policy
(see [file-uploads.md](/docs/api/file-uploads.md); client checks MIME/size as convenience,
server validates authoritatively).

## 11. Unsaved Changes & Long Entries

For final report, evaluations, and long logbook entries (§65):

- `beforeunload` and route-level `useBlocker` (React Router) prompts on discard.
- Offline logbook entries are queued locally and never claimed as saved until SYNCED (§17).
- Final report draft is preserved as `DRAFT` server-side; submission is explicit and confirmed.

## 12. Design Tokens

Design decisions minimize decoration (no excessive animations, no unnecessary gradients —
§73). Tailwind theme extension (in `tailwind.config.js`) defines: a restrained academic palette
(neutral grays + one primary academic tone + semantic success/warning/danger), spacing scale,
typography (comfortable body text, no tiny text), and focus states. Tokens are the only place
colors/borders are defined — components consume tokens, keeping appearance consistent.