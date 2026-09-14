import { create } from 'zustand';
import { listQueue, syncPendingActivities, QUEUE_STORE } from '../offline/dailyActivityQueue';
import { getAllQueueItems } from '../offline/idb';

/**
 * Global offline/sync state (Master Fixation).
 *
 * Centralizes:
 *  - connectionStatus   ONLINE / OFFLINE      (from navigator.onLine events)
 *  - syncStatus         IDLE / PENDING / SYNCING / SYNCED / SYNC_ERROR
 *  - pendingCount       number of unsynced items in the offline queue
 *  - lastSyncAt         ISO timestamp of the last completed sync
 *  - syncItemStates     per-queue-item status map (localId -> state)
 *
 * It coordinates the existing IndexedDB logbook queue without duplicating it:
 * the queue (offline/dailyActivityQueue) remains the single source of truth for
 * stored payloads; this store only mirrors counts and lifecycle status.
 * No tokens, passwords or secrets are ever stored here.
 */

export const SYNC_STATUS = {
  IDLE: 'IDLE',
  PENDING: 'PENDING',
  SYNCING: 'SYNCING',
  SYNCED: 'SYNCED',
  SYNC_ERROR: 'SYNC_ERROR',
};

export const CONNECTION_STATUS = {
  ONLINE: 'ONLINE',
  OFFLINE: 'OFFLINE',
};

const useSyncStore = create((set, get) => ({
  connectionStatus: typeof navigator !== 'undefined' && navigator.onLine ? CONNECTION_STATUS.ONLINE : CONNECTION_STATUS.OFFLINE,
  syncStatus: SYNC_STATUS.IDLE,
  pendingCount: 0,
  lastSyncAt: null,
  syncItemStates: {},
  listenersAttached: false,

  /** Attach browser online/offline listeners once (idempotent). */
  attachListeners() {
    if (get().listenersAttached || typeof window === 'undefined') return;
    set({ listenersAttached: true });

    const setOnline = () => set({ connectionStatus: CONNECTION_STATUS.ONLINE });
    const setOffline = () => set({ connectionStatus: CONNECTION_STATUS.OFFLINE });

    window.addEventListener('online', setOnline);
    window.addEventListener('offline', setOffline);

    // count any queued + still-unsynced items when the app connects
    get().refreshPendingCount();
  },

  /** Re-read the offline queue length (includes pending + failed). */
  async refreshPendingCount() {
    try {
      const items = await listQueue();
      const pendingCount = items.filter((i) => i.state === 'pending').length;
      const syncItemStates = {};
      for (const item of items) syncItemStates[item.localId] = item.state;
      set({ pendingCount, syncItemStates, syncStatus: pendingCount > 0 ? SYNC_STATUS.PENDING : get().syncStatus });
    } catch {
      /* queue unavailable — keep last known values */
    }
  },

  /** Flush the offline queue. Only runs when online. */
  async syncNow() {
    const { connectionStatus } = get();
    if (connectionStatus !== CONNECTION_STATUS.ONLINE) {
      set({ syncStatus: SYNC_STATUS.IDLE });
      return { synced: 0, failed: 0, pending: 0, offline: true };
    }

    set({ syncStatus: SYNC_STATUS.SYNCING });
    let failed = false;
    try {
      const results = await syncPendingActivities({
        onProgress: (item, state) => {
          set((prev) => ({
            syncItemStates: { ...prev.syncItemStates, [item.localId]: state },
          }));
        },
      });
      failed = results.failed > 0 || results.pending > 0;
      await get().refreshPendingCount();
      set({ syncStatus: failed ? SYNC_STATUS.SYNC_ERROR : SYNC_STATUS.SYNCED, lastSyncAt: new Date().toISOString() });
      return results;
    } catch (error) {
      await get().refreshPendingCount();
      set({ syncStatus: SYNC_STATUS.SYNC_ERROR, lastSyncAt: new Date().toISOString() });
      return { synced: 0, failed: 1, pending: 0, error };
    }
  },

  /** Mark items as enqueued (called by logbook after local writes). */
  async markEnqueued() {
    await get().refreshPendingCount();
  },
}));

export default useSyncStore;

export { getAllQueueItems, QUEUE_STORE };