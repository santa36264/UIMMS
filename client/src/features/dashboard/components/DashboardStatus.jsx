import { AlertIcon, RefreshIcon } from './icons';

/**
 * Partial-failure banner. Each failed source is named and gets its own Retry
 * action so one bad endpoint never blocks the rest of the dashboard.
 */
export default function DashboardStatus({ errors = [], loading = false }) {
  if (!errors.length) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3"
    >
      <div className="flex gap-3">
        <AlertIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-amber-900">Some dashboard data is unavailable</p>
          <p className="mt-0.5 text-xs text-amber-800">
            {loading ? 'Refreshing now…' : 'Other sections are based on live data.'}
          </p>
          <ul className="mt-2 space-y-1.5">
            {errors.map((error) => (
              <li key={error.key} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-amber-900">
                <span className="font-medium">{error.label || error.key}:</span>
                <span className="text-amber-800">{error.message}</span>
                {typeof error.retry === 'function' && (
                  <button
                    type="button"
                    onClick={error.retry}
                    className="inline-flex items-center gap-1 rounded border border-amber-300 bg-white px-2 py-0.5 font-medium text-amber-800 transition hover:bg-amber-100 ui-focus"
                  >
                    <RefreshIcon className="h-3 w-3" />
                    Retry
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
