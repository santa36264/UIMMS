# UIMMS UI/UX Guidelines

Stage 06 — Frontend Architecture & UI/UX Specification.

This document specifies the experience principles, responsive behavior, accessibility,
frontend security, performance, charts/analytics presentation, and data-visualization rules.
Detailed component behaviors (status badges, loading/error/empty states, forms, tables,
dialogs, unsaved changes) are in [components.md](/docs/frontend/components.md).

---

## 1. Design Principles (§73)

UIMMS should feel:

- professional · academic · trustworthy · simple · modern · responsive · practical

**Avoid:** excessive animations, unnecessary gradients, dashboard clutter, tiny text, overly
complex navigation, decorative charts with no value.

**Priority:** usability over visual effects. Layouts are information-dense but calm; motion is
subtle and purposeful; navigation is flat and predictable.

## 2. Visual Foundation

- Neutral academic palette (grays) + one primary tone + semantic success/warning/danger.
- Comfortable body text (≥ 16 px base; no tiny text).
- Consistent spacing and border-radius via Tailwind theme tokens
  ([components.md](/docs/frontend/components.md) §12).
- Status communicated with color **and** label/icon — never color-only (§54).

## 3. Responsive Design (§53)

The application must work on desktop, laptop, tablet, and mobile. Priority mobile surfaces:
**students, company supervisors, logbook, evaluation**.

| Surface | Layout |
| ------- | ------ |
| Desktop | Sidebar + top nav + breadcrumbs; tables, cards, charts side by side |
| Tablet | Collapsible sidebar; tables remain; filters compact |
| Mobile | Bottom navigation / drawer; tables → cards (or horizontal scroll only when necessary); filters in a drawer; dashboards → stacked cards + collapsible sections |

Use responsive Tailwind utilities (`sm:/md:/lg:`). **No desktop-only interfaces** — every
screen has a defined mobile layout (route catalog lists it per page).

## 4. Dashboard Responsiveness (§62)

- Desktop: cards + charts + tables in a grid.
- Mobile: cards + compact lists + collapsible sections; charts are resized or replaced with a
  summarized textual breakdown (see §7) so complex desktop charts are never unusable on mobile.

## 5. Accessibility (§54)

- Semantic HTML landmarks (header/nav/main/footer).
- Full keyboard navigation + visible focus rings.
- Accessible labels (`<label>`/`aria-label`), `aria-invalid` + `aria-describedby` on form
  errors, `aria-live` for toasts/status changes.
- Sufficient color contrast (AA) and non-color status indicators.
- Accessible dialogs: `role="dialog"`, focus trap, `Esc` to close, `aria-modal`.
- Accessible buttons/links (real buttons for actions, real links for navigation).

## 6. Charts & Analytics UI (§61, §74)

Charts use **Recharts**, only where they add value (ADR-FE-11). No decorative charts.

| Role | Allowed charts |
| ---- | -------------- |
| Coordinator | placement status (donut/bars), department placement rate, organization distribution, supervisor workload |
| HOD | department placement statistics, completion, grades |

Data-visualization rules:

- Meaningful labels and useful units (counts, percentages).
- **Every important chart has a textual summary** (e.g. "63 of 120 students placed — 52%").
- Responsive chart wrappers (`ChartCard`); accessible alternative for screen readers
  (summarized text is the accessible alternative).
- Charts are data from `/analytics/*` and `/dashboard/*` — no client-side fabrication.
- Grade weights are configurable; charts never hard-code 40/20/40 (ADR-FE-11).

## 7. Frontend Security (§66)

- **Never trust frontend authorization** — route guards and hidden buttons are UX only;
  backend authorization is authoritative (ADR-FE-02).
- **No sensitive secrets in source code** — tokens, secrets, and the refresh-strategy
  internals stay out of source; env vars only for public config.
- **Render/sanitize user content safely** — React default escaping; no dangerously-set-innerHTML
  without a reviewed sanitization path.
- **Avoid dangerous HTML rendering** — no raw HTML from server content into the DOM.
- **Protect sensitive routes** — role guards + session-expiry handling on all protected paths.
- **Handle expired authentication** — silent refresh once, then session-expired flow
  ([api-integration.md](/docs/frontend/api-integration.md) §1.2).
- **Avoid exposing tokens unnecessarily** — tokens held in the auth layer, injected via
  interceptor, never rendered or logged; console logs never include tokens or user secrets.
- **Use HTTPS in production** (reverse proxy terminates TLS; dev is localhost).
- Document downloads go through authorized API calls — the frontend never assumes a document
  URL is public (§63, [components.md](/docs/frontend/components.md) §10).

## 8. Frontend Performance (§67)

- Code splitting + lazy routes per role area (ADR-FE-02).
- Pagination consistent with API (`page/limit`); no unbounded list fetches.
- Image optimization (icons/logo as optimized assets; no heavy images).
- Caching: service-worker precache of shell (future), static asset hashing
  ([pwa.md](/docs/frontend/pwa.md)).
- Avoid unnecessary re-renders — memoized list rows, stable callbacks, store
  selectors instead of full-store subscriptions.
- Debounced searches (~300 ms).
- Efficient charts — Recharts loaded only with coordinator/HOD chunks; charts sized and
  memoized; no animation loops for static data.
- Offline caching only for the shell + logbook queue (not stale for verification screens).
- **Do not prematurely optimize every component** — optimize the hot paths (lists, logbook,
  dashboards, evaluations), not trivial components.

## 9. Navigation & Feedback Consistency

- Actions give immediate feedback: optimistic only where safe (mark-notification-read) with
  rollback; otherwise loading → success/error toast.
- Confirmation dialogs only for destructive/important actions
  ([components.md](/docs/frontend/components.md) §9).
- Unsaved-changes guard for final report, evaluations, and long logbook entries
  ([components.md](/docs/frontend/components.md) §11).
- Empty states always include a relevant action when available (e.g. "Create placement
  request"); never show an empty state while still loading (§52).