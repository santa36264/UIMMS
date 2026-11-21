import { AlertCircleIcon, InboxIcon } from '../icons';

export function EmptyState({ icon, title, description, action, className = '' }) {
  return (
    <div
      role="status"
      className={`ui-surface-subtle flex flex-col items-center justify-center px-4 py-12 text-center ${className}`}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white text-slate-400 shadow-sm">
        {icon || <InboxIcon className="h-5 w-5" />}
      </div>
      <p className="text-sm font-semibold text-slate-700">{title || 'Nothing here yet'}</p>
      {description && <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">{description}</p>}
      {action && <div className="mt-4" data-no-print>{action}</div>}
    </div>
  );
}

export function ErrorState({ title, message, onRetry, retryLabel = 'Try again', action, className = '' }) {
  return (
    <div
      role="alert"
      className={`flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50/70 px-4 py-10 text-center ${className}`}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-white text-red-600 shadow-sm">
        <AlertCircleIcon className="h-5 w-5" />
      </div>
      <p className="text-sm font-semibold text-red-800">{title || 'Something went wrong'}</p>
      {message && <p className="mt-1 max-w-md text-xs leading-relaxed text-red-700">{message}</p>}
      {(onRetry || action) && (
        <div className="mt-4" data-no-print>
          {action || (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex h-8 items-center justify-center rounded-lg border border-red-300 bg-white px-3 text-sm font-medium text-red-700 transition-colors hover:bg-red-100 ui-focus"
            >
              {retryLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
