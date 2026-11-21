import { ChevronLeftIcon } from '../icons';

export default function PageHeader({
  title,
  subtitle,
  actions,
  backTo,
  backLabel = 'Back',
  className = '',
  titleClassName = '',
  id,
  children,
}) {
  return (
    <div className={`mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between ${className}`}>
      <div className="min-w-0">
        {backTo && (
          <button
            type="button"
            onClick={backTo}
            className="mb-2 inline-flex items-center gap-1 rounded-md text-xs font-medium text-brand-700 transition-colors hover:text-brand-800 ui-focus"
          >
            <ChevronLeftIcon className="h-4 w-4" />
            {backLabel}
          </button>
        )}
        <h1 id={id} className={`text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl ${titleClassName}`}>
          {title}
        </h1>
        {subtitle && <p className="mt-1 max-w-2xl text-sm text-slate-500">{subtitle}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 sm:justify-end">{actions}</div>}
    </div>
  );
}
