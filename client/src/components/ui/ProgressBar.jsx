const tones = {
  indigo: 'bg-brand-600',
  brand: 'bg-brand-600',
  green: 'bg-emerald-500',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  red: 'bg-red-500',
};

export default function ProgressBar({ value, max = 100, tone = 'indigo', className = '', showLabel, label, description, descriptionId, ...rest }) {
  const numericValue = Number(value) || 0;
  const numericMax = Number(max) > 0 ? Number(max) : 100;
  const pct = Math.max(0, Math.min(100, Math.round((numericValue / numericMax) * 100)));
  const barTone = tones[tone] || tones.brand;
  const accessibleName = label || description || 'Progress';

  return (
    <div className={`w-full ${className}`}>
      <div
        role="progressbar"
        aria-label={label || undefined}
        aria-describedby={descriptionId}
        aria-valuenow={numericValue}
        aria-valuemin={0}
        aria-valuemax={numericMax}
        aria-valuetext={`${pct}%`}
        className="h-2 w-full overflow-hidden rounded-full bg-slate-200"
        title={description || accessibleName}
        {...rest}
      >
        <div className={`h-full rounded-full transition-all ${barTone}`} style={{ width: `${pct}%` }} aria-hidden="true" />
      </div>
      {showLabel !== false && <p className="mt-1 text-right text-xs tabular-nums text-slate-500">{pct}%</p>}
    </div>
  );
}
