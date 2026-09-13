export default function ProgressBar({ value, max = 100, tone = 'indigo', className = '', showLabel }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0;
  const barTone = {
    indigo: 'bg-indigo-500',
    green: 'bg-emerald-500',
    amber: 'bg-amber-500',
    red: 'bg-red-500',
  }[tone] || 'bg-indigo-500';

  return (
    <div className={`w-full ${className}`}>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
        <div className={`h-full ${barTone} rounded-full transition-all`} style={{ width: `${pct}%` }} />
      </div>
      {showLabel !== false && <p className="mt-1 text-right text-xs text-slate-500">{pct}%</p>}
    </div>
  );
}