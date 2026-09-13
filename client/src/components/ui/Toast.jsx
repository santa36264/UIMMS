import useToastStore, { toastSuccess, toastError, toastInfo } from '../../stores/toastStore';

function ToastIcon({ type }) {
  const cls = {
    success: 'text-emerald-500',
    error: 'text-red-500',
    info: 'text-blue-500',
  };
  return (
    <svg className={`h-5 w-5 mt-0.5 ${cls[type] || cls.info}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      {type === 'success' && (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
      )}
      {type === 'error' && (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
      )}
      {type === 'info' && (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      )}
    </svg>
  );
}

export default function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] flex w-80 flex-col gap-2">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 shadow-lg"
          role="status"
        >
          <ToastIcon type={t.type} />
          <p className="flex-1 text-sm text-slate-700">{t.message}</p>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            aria-label="Dismiss"
            className="text-slate-400 hover:text-slate-600"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      ))}
    </div>
  );
}

export { toastSuccess, toastError, toastInfo };