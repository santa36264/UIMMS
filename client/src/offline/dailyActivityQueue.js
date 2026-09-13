import {
  addQueueItem,
  getAllQueueItems,
  updateQueueItem,
  removeQueueItem,
} from './idb';
import { createActivity } from '../features/dailyActivities/api';
import { getErrorMessage } from '../services/api';

export const QUEUE_STORE = 'dailyActivities';

/**
 * Enqueue a daily-activity entry locally. Returns the local record id.
 * Payload must be the exact create body accepted by POST /daily-activities.
 */
export async function enqueueDailyActivity(payload) {
  return addQueueItem(QUEUE_STORE, {
    payload,
    state: 'pending',
    attempts: 0,
    error: null,
    createdAt: new Date().toISOString(),
  });
}

export async function listQueue() {
  const items = await getAllQueueItems(QUEUE_STORE);
  return items.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}

export async function removeQueuedItem(localId) {
  return removeQueueItem(QUEUE_STORE, localId);
}

/**
 * Flush pending logbook entries to the backend.
 *
 * Distinguishes transient (network) failures from permanent ones:
 *  - Network/5xx errors: kept `pending` for a later retry.
 *  - 4xx validation/authorization errors: marked `failed` (not retried).
 *  - Success: marked `synced` with the server id, then removed from the queue.
 *
 * NOTE: the backend has no per-entry idempotency key. A response lost after a
 * successful create will be retried and may create a duplicate entry. The
 * window is deliberately narrow (only network errors retry); this limitation
 * is documented in docs/implementation/stage-17.md.
 */
export async function syncPendingActivities({ onProgress } = {}) {
  const items = await listQueue();
  const results = { synced: 0, failed: 0, pending: 0 };

  for (const item of items) {
    if (item.state === 'failed') {
      results.failed += 1;
      continue;
    }
    if (onProgress) onProgress(item, 'syncing');

    try {
      const created = await createActivity(item.payload);
      await removeQueuedItem(item.localId);
      results.synced += 1;
      if (onProgress) onProgress({ ...item, serverId: created?.id }, 'synced');
    } catch (error) {
      const status = error?.response?.status;
      const isTransient = !status || status >= 500 || status === 429;
      if (isTransient) {
        await updateQueueItem(QUEUE_STORE, item.localId, {
          state: 'pending',
          attempts: (item.attempts || 0) + 1,
          error: getErrorMessage(error),
        });
        results.pending += 1;
        if (onProgress) onProgress(item, 'pending');
      } else {
        await updateQueueItem(QUEUE_STORE, item.localId, {
          state: 'failed',
          attempts: (item.attempts || 0) + 1,
          error: getErrorMessage(error),
        });
        results.failed += 1;
        if (onProgress) onProgress(item, 'failed');
      }
    }
  }

  return results;
}