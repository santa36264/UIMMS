/**
 * One StatCard API for every dashboard. Old `variant`/`subtitle` and the
 * DashboardPage `tone="text-green-700"`/`onClick` conventions are supported as
 * aliases so pages can migrate incrementally.
 */
const accents = {
  indigo: 'bg-indigo-100 text-indigo-600',
  brand: 'bg-brand-100 text-brand-700',
  green: 'bg-emerald-100 text-emerald-700',
  emerald: 'bg-emerald-100 text-emerald-700',
  amber: 'bg-amber-100 text-amber-700',
  red: 'bg-red-100 text-red-700',
  blue: 'bg-blue-100 text-blue-700',
  purple: 'bg-violet-100 text-violet-700',
  violet: 'bg-violet-100 text-violet-700',
  teal: 'bg-teal-100 text-teal-700',
  slate: 'bg-slate-100 text-slate-600',
};

const toneText = {
  default: 'text-slate-900',
  slate: 'text-slate-900',
  brand: 'text-brand-700',
  indigo: 'text-indigo-700',
  green: 'text-emerald-700',
  emerald: 'text-emerald-700',
  amber: 'text-amber-700',
  red: 'text-red-700',
  blue: 'text-blue-700',
  purple: 'text-violet-700',
  violet: 'text-violet-700',
  teal: 'text-teal-700',
};

const variantTone = {
  default: 'slate',
  success: 'green',
  danger: 'red',
  warning: 'amber',
  info: 'blue',
};

function valueClassFor(tone, variant) {
  const key = tone || variantTone[variant] || 'brand';
  if (typeof key === 'string' && (key.includes(' ') || key.startsWith('text-'))) return key;
  return toneText[key] || toneText.brand;
}

function accentClassFor(accent, tone, variant) {
  const key = accent || variantTone[variant] || (typeof tone === 'string' && !tone.includes(' ') && !tone.startsWith('text-') ? tone : 'brand');
  return accents[key] || accents.brand;
}

export default function StatCard({
  label,
  value,
  icon,
  accent = 'indigo',
  tone,
  hint,
  subtitle,
  variant,
  onClick,
  className = '',
  titleClassName = '',
  valueClassName = '',
  children,
  ...rest
}) {
  const help = hint || subtitle;
  const Wrapper = onClick ? 'button' : 'div';
  const wrapperProps = onClick
    ? { type: 'button', onClick, 'aria-label': `${label || 'Statistic'}: ${value ?? '-'}${help ? `. ${help}` : ''}` }
    : {};

  return (
    <Wrapper
      className={`ui-card relative flex h-full flex-col overflow-hidden p-4 text-left transition-shadow ${
        onClick ? 'cursor-pointer hover:shadow-lift ui-focus' : ''
      } ${className}`}
      {...wrapperProps}
      {...rest}
    >
      <span className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-brand-600 via-brand-300 to-gold-300" aria-hidden="true" />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-xs font-medium uppercase tracking-wide text-slate-500 ${titleClassName}`}>{label}</p>
          <p className={`mt-1 text-2xl font-semibold tabular-nums ${valueClassFor(tone, variant)} ${valueClassName}`}>
            {value ?? '-'}
          </p>
          {help && <p className="mt-1 text-xs leading-relaxed text-slate-500">{help}</p>}
        </div>
        {icon && (
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${accentClassFor(accent, tone, variant)}`}>
            {icon}
          </div>
        )}
      </div>
      {children && <div className="mt-3 text-xs text-slate-500">{children}</div>}
    </Wrapper>
  );
}
