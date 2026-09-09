# UIMMS Frontend State Management

Stage 06 — Frontend Architecture & UI/UX Specification.

This document defines the Zustand state-management design (§55). The core rule:

- **Global state** (auth/session, UI, notifications, offline sync) lives in small Zustand stores.
- **Server/API data** is **not** placed into global stores; it is fetched through feature
  hooks/services and kept in component/server state, sharing via stores only where genuinely
  shared (ADR-FE-03, ADR-FE-05).

---

## 1. Separation: Global State vs Server State

| Category | Examples | Owner |
| -------- | -------- | ----- |
| **Auth/session** | current user, roles, access/refresh token handling, session status | `authStore` (Zustand) |
| **UI state** | sidebar open/closed, mobile nav, active filters draft, theme, toasts | `uiStore` (Zustand) |
| **Notifications** | unread count, mark-read optimizations | `notificationStore` (Zustand) |
| **Offline sync** | connection status, sync queue summary, per-item sync state | `syncStore` (Zustand) |
| **Server data** | placement lists, requests, documents, evaluations, dashboards | feature hooks (fetch/state) |

Server data is fetched per screen via feature hooks (e.g. `usePlacement(id)`), with a light
caching convention (per-module in-memory map or the sync layer for offline copies) — not global
stores. This keeps components decoupled and avoids "every API response in global state".

## 2. Auth Store (`stores/authStore.js`)

Client-side session convenience only — the backend remains authoritative (security).

- `user` (`id`, `firstName`, `lastName`, `email`, `roles`, `isActive` from `GET /auth/me` /
  login response — no secrets, no `passwordHash`).
- `accessToken`, `refreshToken` (held ephemerally/in-memory for the request cycle; persisted
  per the later auth implementation strategy — see ADR-API-03 note).
- `status`: `idle | authenticating | authenticated | sessionExpired | unauthenticated`.
- Actions: `login()`, `logout()`, `restoreSession()`, `setSessionExpired()`, `setUser()`.
- Session-expiration handling: on repeated 401 (after refresh failure) the store flips to
  `sessionExpired`; the router redirects with a message (see [api-integration.md](/docs/frontend/api-integration.md)).

Never stores: `passwordHash`, JWT secrets, or any internal security data (§45).

## 3. UI Store (`stores/uiStore.js`)

Already present in Stage 01. Extends to:

- `sidebarOpen`, `mobileNavOpen`, `activeNavSection`.
- `activeFiltersDraft` (only for draft filter panels — committed filters live in the URL).
- `theme`/density preferences if later added (not required now).

## 4. Notification Store (`stores/notificationStore.js`)

- `unreadCount` (from `GET /notifications` / events).
- `markRead(id)`, `markAllRead()` with optimistic updates and rollback on error.
- Toast queue for app feedback (success/error/info) — separate small `toastStore` or folded here.

## 5. Offline Synchronization Store (`stores/syncStore.js`)

Tracks the offline logbook (§17, [pwa.md](/docs/frontend/pwa.md)):

- `connectionStatus`: `ONLINE | OFFLINE`.
- `syncStatus`: `IDLE | PENDING | SYNCING | SYNCED | SYNC_ERROR | CONFLICT`.
- `pendingCount`, `lastSyncAt`.
- `syncItemStates: { [clientGeneratedId]: 'pending' | 'syncing' | 'synced' | 'failed' | 'conflict' }`.

The store only mirrors the sync queue state; the actual queue (IndexedDB) and the 
synchronization worker are the sync layer (`features/logbook/`, `pwa/`), future implementation.
The UI must never show an offline entry as server-confirmed until sync says SYNCED
([pwa.md](/docs/frontend/pwa.md) §3).

## 6. Store Rules

1. One responsibility per store; never one giant global store.
2. Per-domain stores if a domain genuinely needs global sharing (e.g. notifications).
3. Server data cached in stores only when required by multiple independent screens for a
   session lifetime (documented case-by-case); otherwise fetched per screen.
4. Deterministic actions and minimal side effects; API calls live in services, stores call
   services.
5. No store holds data the backend can't return (frontend types must match the API, ADR-FE-10).

## 7. Component ↔ Store ↔ Service Flow

```
Screen component
    ▼  feature hooks (usePlacement, usePlacements, useLogin...)
Feature service (services/placementApi.js ...)
    ▼  axios apiClient (interceptors, tokens, errors)
REST API /api/v1
    ▼  JSON (data)
Zustand only for global (auth/ui/notifications/sync)  ←─ server data stays in hook/component state
React UI
```

This mirrors the Stage 03 frontend data flow
([architecture.md](/docs/architecture.md) §3).