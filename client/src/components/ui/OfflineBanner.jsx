import { useEffect } from 'react';
import useSyncStore, { SYNC_STATUS, CONNECTION_STATUS } from '../../stores/syncStore';

/**
 * Global connectivity / sync banner (Master Fixation, §24).
 * Shown whenever the client is offline or the offline logbook queue has
 * unsynced entries. Does not block navigation; it is informational + a
 * manual sync trigger.
 */
export default function OfflineBanner() {
  const connectionStatus = useSyncStore((s) => s.connectionStatus);
  const syncStatus = useSyncStore((s) => s.syncStatus);
  const pendingCount = useSyncStore((s) => s.pendingCount);
  const attachListeners = useSyncStore((s) => s.attachListeners);
  const syncNow = useSyncStore((s) => s.syncNow);

  useEffect(() => {
    attachListeners();
  }, [attachListeners]);

  const isOffline = connectionStatus === CONNECTION_STATUS.OFFLINE;
  const isSyncing = syncStatus === SYNC_STATUS.SYNCING;
  const show = isOffline || pendingCount > 0 || isSyncing;

  if (!show) return null;

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs ${
        isOffline
          ? 'border-red-200 bg-red-50 text-red-700'
          : 'border-amber-200 bg-amber-50 text-amber-800'
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-2">
        {isOffline ? (
          <span className="font-medium">You are offline</span>
        ) : (
          <span className="font-medium">
            {isSyncing ? 'Syncing offline entries…' : `${pendingCount} offline entr${pendingCount === 1 ? 'y' : 'ies'} waiting to sync`}
          </span>
        )}
        {!isOffline && pendingCount > 0 && !isSyncing && (
          <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[11px] font-semibold">{pendingCount}</span>
        )}
      </div>

      {!isOffline && pendingCount > 0 && !isSyncing && (
        <button
          type="button"
          onClick={() => syncNow()}
          className="rounded border border-amber-300 bg-white px-2 py-1 font-medium text-amber-800 hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
        >
          Sync now
        </button>
      )}
      {isSyncing && <span className="inline-flex items-center gap-1.5"><Spinner /> Syncing…</span>}
    </div>
  );
}

function Spinner() {
  return (
    <span className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />
  );
}