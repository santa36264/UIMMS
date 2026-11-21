export default function Pagination({
  page,
  totalPages,
  total,
  onPageChange,
  pageSize = 10,
  showSummary = true,
  className = '',
  label = 'Pagination',
}) {
  const size = Number(pageSize) > 0 ? Number(pageSize) : 10;
  const effectiveTotal = total ?? (totalPages ? totalPages * size : 0);
  const effectiveTotalPages = totalPages ?? (effectiveTotal ? Math.ceil(effectiveTotal / size) : 0);
  if (!effectiveTotal || effectiveTotalPages <= 1) return null;

  const current = Math.max(1, Number(page) || 1);
  const siblings = 1;
  const pages = [];
  for (let p = 1; p <= effectiveTotalPages; p += 1) {
    if (p === 1 || p === effectiveTotalPages || Math.abs(p - current) <= siblings) {
      pages.push(p);
    } else if (pages[pages.length - 1] !== '…') {
      pages.push('…');
    }
  }

  const first = effectiveTotal === 0 ? 0 : (current - 1) * size + 1;
  const last = Math.min(current * size, effectiveTotal);
  const baseButton = 'inline-flex h-8 min-w-[2rem] items-center justify-center rounded-lg border px-2 text-xs font-medium transition-colors ui-focus disabled:cursor-not-allowed disabled:opacity-50';

  return (
    <div className={`mt-4 flex flex-col gap-3 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between ${className}`}>
      {showSummary && (
        <p className="tabular-nums">
          Showing <span className="font-medium text-slate-800">{first.toLocaleString()}</span>–
          <span className="font-medium text-slate-800">{last.toLocaleString()}</span> of{' '}
          <span className="font-medium text-slate-800">{effectiveTotal.toLocaleString()}</span>
        </p>
      )}
      <nav aria-label={label} className="flex items-center gap-1">
        <button
          type="button"
          disabled={current <= 1}
          onClick={() => onPageChange(current - 1)}
          aria-label="Previous page"
          className={`${baseButton} border-slate-300 bg-white hover:bg-slate-50`}
        >
          Prev
        </button>
        {pages.map((p, index) =>
          p === '…' ? (
            <span key={`gap-${index}`} aria-hidden="true" className="px-1 text-xs text-slate-400">
              …
            </span>
          ) : (
            <button
              key={p}
              type="button"
              onClick={() => onPageChange(p)}
              aria-label={`Page ${p}`}
              aria-current={p === current ? 'page' : undefined}
              className={`${baseButton} ${
                p === current
                  ? 'border-brand-700 bg-brand-700 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:border-brand-300 hover:bg-brand-50'
              }`}
            >
              {p}
            </button>
          ),
        )}
        <button
          type="button"
          disabled={current >= effectiveTotalPages}
          onClick={() => onPageChange(current + 1)}
          aria-label="Next page"
          className={`${baseButton} border-slate-300 bg-white hover:bg-slate-50`}
        >
          Next
        </button>
      </nav>
    </div>
  );
}
