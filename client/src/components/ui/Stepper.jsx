import { CheckIcon } from '../icons';

export default function Stepper({ steps = [], current = 0, onChange, className = '', ariaLabel = 'Progress' }) {
  const items = steps.map((step) => (typeof step === 'string' ? { key: step, label: step } : step));

  return (
    <ol aria-label={ariaLabel} className={`flex flex-wrap items-center ${className}`}>
      {items.map((step, index) => {
        const isDone = index < current;
        const isCurrent = index === current;
        const canNavigate = Boolean(onChange) && index <= current;
        const label = typeof step.label === 'string' ? step.label : `Step ${index + 1}`;

        return (
          <li key={step.key ?? step.label ?? index} className="flex flex-1 items-center last:flex-none">
            <button
              type="button"
              disabled={!canNavigate}
              aria-current={isCurrent ? 'step' : undefined}
              aria-label={`Step ${index + 1}: ${label}${isDone ? ' (completed)' : ''}`}
              onClick={() => canNavigate && onChange(index)}
              className={`group flex items-center gap-2 rounded-md ui-focus ${
                canNavigate ? 'cursor-pointer' : 'cursor-default'
              }`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                  isDone
                    ? 'bg-emerald-500 text-white'
                    : isCurrent
                      ? 'bg-brand-700 text-white'
                      : 'bg-slate-200 text-slate-500'
                }`}
                aria-hidden="true"
              >
                {isDone ? <CheckIcon className="h-4 w-4" /> : index + 1}
              </span>
              <span
                className={`text-xs font-medium ${
                  isCurrent ? 'text-brand-700' : isDone ? 'text-slate-600' : 'text-slate-400'
                }`}
              >
                {step.label}
              </span>
            </button>
            {index < items.length - 1 && (
              <span
                className={`mx-2 h-0.5 flex-1 rounded ${index < current ? 'bg-emerald-400' : 'bg-slate-200'}`}
                aria-hidden="true"
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
