# UIMMS PWA, Offline & IndexedDB Design

Stage 06 — Frontend Architecture & UI/UX Specification.

This document defines the future PWA architecture (§58), IndexedDB data structure (§59), the
offline logbook UX (§17), and offline conflict UX (§60). **Nothing here is implemented in
Stage 06** — it is the design contract for the PWA stage (ADR-FE-06, ADR-FE-07).

---

## 1. PWA Architecture (§58)

Requirements: installable application, service worker, cache strategy, offline shell,
IndexedDB, background synchronization where supported, visible synchronization status.

| Area | Design |
| ---- | ------ |
| **Installable** | Web App Manifest (name, icons, theme color) + install prompt surface; served with the built SPA |
| **Service worker** | Registered at startup; versioned; updates on new release |
| **Offline shell** | App shell (HTML/CSS/JS shell, static assets, logo) precached so the app opens offline |
| **Cache strategy** | Stale-while-revalidate for static assets; network-first for API data with offline fallback to IndexedDB cache; cache-busting via revisioned assets |
| **Background sync** | Where supported, a `sync` event flushes the logbook queue when connectivity returns; otherwise sync on the `online`/`visibilitychange` events |
| **Sync status** | A visible indicator (see §3) |
| **Scope** | PWA/offline capability is centered on the **student logbook**. Other screens are progressively enhanced but not designed for full offline authoring |

The mandatory `LATER` boundary holds: no complete PWA, service worker, or IndexedDB
implementation in this stage.

## 2. IndexedDB Design (§59)

IndexedDB is a **local cache/queue only** — it is **not** an authoritative duplicate database.
The server database remains authoritative; offline data passes server validation/authorization
on sync ([architecture.md](/docs/architecture.md) §12).

Conceptual object stores (design only):

| Store | Records | Purpose |
| ----- | ------- | ------- |
| `pending_activities` | local logbook entries not yet sent | Offline authoring |
| `sync_queue` | `{ clientGeneratedId, entity, payload, attempts, nextAttemptAt }` | Serialized queue of pending creates/updates |
| `sync_attempts` | history of send attempts | Diagnostics + retry scheduling |
| `client_generated_ids` | `{ clientGeneratedId → serverId }` | Idempotency mapping (ADR-API-05) — prevents double-insert when a queued record already exists on the server |
| `meta` | `{ lastSyncAt, schemaVersion, userSnapshot }` | Local sync bookkeeping |

Local data semantics (matching the Stage 05 `/activities/sync` contract):

- Each offline entry gets a **client-generated ID** (`clientGeneratedId`, UUID) created locally.
- On sync, the API receives `{ items: [ { clientGeneratedId, placementId, activityDate,
  weekNumber, activities, ... , updatedAt } ] }` and returns per-item `created | exists | conflict`
  ([endpoints.md](/docs/api/endpoints.md) → `POST /activities/sync`).
- `exists` (already on server) resolves to the server ID via `client_generated_ids`.
- A failed/conflicted item stays in the queue — local work is **never silently discarded** (§60).
- `lastSyncAt` drives "sync up-to-date" messaging.

## 3. Offline Logbook UX (§17)

The logbook timeline states must be clearly visible:

```
ONLINE   OFFLINE   SYNCING   SYNCED   SYNC ERROR
```

- **ONLINE:** normal operation; entries save to server immediately.
- **OFFLINE:** `OfflineBanner` shown; entry actions switch to local-only; user can still create
  and edit allowed entries.
- **SYNCING:** banner shows the pending count while the queue flushes.
- **SYNCED:** confirmation shown once `lastSyncAt` updates; an entry is only marked as saved on
  the server when its sync status is **SYNCED**.
- **SYNC ERROR:** banner with retry; per-item `failed` state; details available.

Rule: **never pretend an offline entry is server-confirmed until synchronization succeeds**
(§17, ADR-FE-07).

## 4. Offline Conflict UX (§60)

Per-item states: `Pending → Syncing → Synced | Failed | Conflict`.

| State | Meaning | UI |
| ----- | ------- | -- |
| Pending | queued, not yet sent | badge "Waiting to sync" |
| Syncing | currently being sent | spinner |
| Synced | server confirmed | green "Saved" (with server ID mapped via client-generated ID) |
| Failed | network/validation failure | red "Not synced — retry" + reason; user can retry individually or in batch |
| Conflict | server rejected or duplicate/version clash | `conflict` result from `/activities/sync`; the UI explains the conflict and offers resolution (edit locally and retry, or view the server record). Data is never deleted automatically |

The sync store ([state-management.md](/docs/frontend/state-management.md) §5) mirrors these
states so the UI stays consistent even while screens re-render.

## 5. Caching & Verification

- Static assets: versioned hashes (Vite build output) → safe cache-busting.
- API responses: network-first; optional IndexedDB cache for read-only lists (e.g. cached
  catalog values) with revalidation. Cached read data is clearly labeled as "cached" when stale.
- Public verification page (`/verify/support-letters/:code`) is never served from a stale cache
  — it always hits the network (validity must be fresh).
- Service worker scope limited to the app origin; no third-party caching.

## 6. Performance & Offline

- Installability does not require heavy runtime cost; precache only the shell + critical
  chunks, lazy-load role chunks on demand.
- Background sync is a low-frequency operation (logbook queue), so it will not hammer the API.
- Offline entry limits: sync queue is capped and surfaced (e.g. "12 items waiting"); large
  queues prompt the user to reconnect or review.

## 7. Consistency

- IndexedDB store names and fields above align with the `/activities/sync` contract from
  [endpoints.md](/docs/api/endpoints.md) and idempotency rules (ADR-API-05).
- No duplicate authoritative database: the server remains the source of truth; the local layer
  only mirrors, queues, and maps identifiers.
- All offline behaviors are `LATER` (implementation deferred); this document is the design
  contract, not an implementation.