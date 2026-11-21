import useToastStore, { toastSuccess, toastError, toastInfo } from '../../stores/toastStore';

const TONES = {
  success: {
    accent: 'border-l-emerald-500',
    icon: 'text-emerald-500',
  },
  error: {
    accent: 'border-l-red-500',
    icon: 'text-red-500',
  },
  info: {
    accent: 'border-l-blue-500',
    icon: 'text-blue-500',
  },
};

function ToastIcon({ type }) {
  const tone = TONES[type] || TONES.info;
  return (
    <svg className={`mt-0.5 h-5 w-5 shrink-0 ${tone.icon}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
      {type === 'success' && (
        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
      )}
      {type === 'error' && (
        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
      )}
      {type !== 'success' && type !== 'error' && (
        <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      )}
    </svg>
  );
}

export default function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);

  return (
    <div
      className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex flex-col gap-2 sm:inset-x-auto sm:right-6 sm:w-[24rem]"
      aria-live="polite"
      aria-atomic="false"
      aria-label="Notifications"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex items-start gap-2.5 rounded-lg border border-slate-200 border-l-4 bg-white px-3 py-2.5 shadow-lg animate-fade-rise ${
            (TONES[t.type] || TONES.info).accent
          }`}
          role={t.type === 'error' ? 'alert' : 'status'}
        >
          <ToastIcon type={t.type} />
          <p className="flex-1 text-sm leading-snug text-slate-700">{t.message}</p>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            aria-label={`Dismiss notification: ${t.message}`}
            className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-300"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      ))}
    </div>
  );
}

export { toastSuccess, toastError, toastInfo };
