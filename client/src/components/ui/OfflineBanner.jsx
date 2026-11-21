import { useEffect } from 'react';
import useSyncStore, { SYNC_STATUS, CONNECTION_STATUS } from '../../stores/syncStore';
import Spinner from './Spinner';

/**
 * Global connectivity / sync banner.
 * Shown whenever the client is offline or the offline logbook queue has
 * unsynced entries. It never blocks navigation; it is informational plus a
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

  const title = isOffline
    ? 'You are offline'
    : isSyncing
      ? 'Syncing offline entries'
      : `${pendingCount} offline entr${pendingCount === 1 ? 'y' : 'ies'} waiting to sync`;
  const detail = isOffline
    ? 'New entries are saved on this device until the connection returns.'
    : isSyncing
      ? 'Uploading saved entries in the background.'
      : 'They will be uploaded automatically when you are online.';

  return (
    <div
      className={`flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-4 py-2 text-xs sm:px-6 ${
        isOffline
          ? 'border-red-200 bg-red-50 text-red-800'
          : 'border-amber-200 bg-amber-50 text-amber-900'
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
            isOffline ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-700'
          }`}
          aria-hidden="true"
        >
          {isOffline ? (
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M8.53 8.53A11.4 11.4 0 0012 9c3.5 0 6.7 1.4 9 4M5 12.5A12 12 0 018.5 10m2 4.5a5 5 0 015 0M12 20h.01" />
            </svg>
          ) : (
            <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M7 16a4 4 0 01-.88-7.9A5 5 0 0116 6.9a4.5 4.5 0 011 8.85M12 19V9m0 0l-3 3m3-3l3 3" />
            </svg>
          )}
        </span>
        <div className="min-w-0">
          <p className="font-semibold leading-tight">{title}</p>
          <p className="mt-0.5 text-[11px] leading-tight opacity-80">{detail}</p>
        </div>
        {!isOffline && pendingCount > 0 && !isSyncing && (
          <span className="shrink-0 rounded-full bg-amber-200/80 px-2 py-0.5 text-[11px] font-semibold">
            {pendingCount}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        {isSyncing && (
          <span aria-hidden="true">
            <Spinner className="text-amber-700" />
          </span>
        )}
        {!isOffline && pendingCount > 0 && !isSyncing && (
          <button
            type="button"
            onClick={() => syncNow()}
            className="shrink-0 rounded-md border border-amber-300 bg-white px-2.5 py-1 font-semibold text-amber-800 shadow-sm hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
          >
            Sync now
          </button>
        )}
      </div>
    </div>
  );
}
