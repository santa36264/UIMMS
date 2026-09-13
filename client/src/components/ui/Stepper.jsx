export default function Stepper({ steps, current, onChange }) {
  return (
    <ol className="flex items-center gap-0" aria-label="Progress">
      {steps.map((step, i) => {
        const isDone = i < current;
        const isCurrent = i === current;
        return (
          <li key={step.key} className="flex flex-1 items-center last:flex-none">
            <button
              type="button"
              onClick={() => onChange && i <= current && onChange(i)}
              className={`group flex items-center gap-2 ${
                onChange && i <= current ? 'cursor-pointer' : 'cursor-default'
              }`}
            >
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold transition ${
                  isDone
                    ? 'bg-emerald-500 text-white'
                    : isCurrent
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-200 text-slate-500'
                }`}
              >
                {isDone ? (
                  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  i + 1
                )}
              </span>
              <span
                className={`text-xs font-medium ${
                  isCurrent ? 'text-indigo-600' : isDone ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                {step.label}
              </span>
            </button>
            {i < steps.length - 1 && (
              <span
                className={`mx-2 h-0.5 flex-1 rounded ${i < current ? 'bg-emerald-400' : 'bg-slate-200'}`}
                aria-hidden="true"
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}