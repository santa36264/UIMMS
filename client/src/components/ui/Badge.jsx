import { XIcon } from '../icons';

const tones = {
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  amber: 'bg-amber-50 text-amber-700 border-amber-200',
  red: 'bg-red-50 text-red-700 border-red-200',
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
  brand: 'bg-brand-50 text-brand-700 border-brand-200',
  gold: 'bg-gold-50 text-gold-700 border-gold-200',
  // Call-site aliases seen in existing pages.
  secondary: 'bg-slate-100 text-slate-700 border-slate-200',
  success: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  warning: 'bg-amber-50 text-amber-700 border-amber-200',
  danger: 'bg-red-50 text-red-700 border-red-200',
  info: 'bg-blue-50 text-blue-700 border-blue-200',
};

const sizes = {
  sm: 'px-1.5 py-0.5 text-[10px]',
  md: 'px-2 py-0.5 text-xs',
};

export default function Badge({
  tone = 'slate',
  variant,
  size = 'md',
  children,
  className = '',
  onRemove,
  removeLabel,
  ...rest
}) {
  const resolvedTone = variant || tone;
  const textLabel = typeof children === 'string' || typeof children === 'number' ? String(children) : 'item';
  const label = removeLabel || `Remove ${textLabel}`;

  return (
    <span
      className={`inline-flex max-w-full items-center gap-1 rounded-full border font-medium ${sizes[size] || sizes.md} ${tones[resolvedTone] || tones.slate} ${className}`}
      {...rest}
    >
      <span className="truncate">{children}</span>
      {onRemove && (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onRemove(event);
          }}
          aria-label={label}
          className="-mr-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-black/10 ui-focus"
        >
          <XIcon className="h-3 w-3" />
        </button>
      )}
    </span>
  );
}
