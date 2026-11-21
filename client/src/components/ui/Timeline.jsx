import Badge from './Badge';

export default function Timeline({ items, className = '', ariaLabel = 'Timeline' }) {
  if (!items || items.length === 0) {
    return <p className="text-sm text-slate-400" role="status">No history yet.</p>;
  }

  return (
    <ol className={`relative ml-3 border-l border-slate-200 ${className}`} aria-label={ariaLabel}>
      {items.map((item, index) => {
        const dateTime = item.dateTime || item.time || item.date;
        return (
          <li key={item.id ?? item.key ?? `${item.title || 'item'}-${index}`} className="mb-4 ml-4">
            <span
              className={`absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full border-2 ${
                item.active ? 'border-brand-600 bg-white' : 'border-slate-300 bg-white'
              }`}
              aria-hidden="true"
            />
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-medium text-slate-800">{item.title}</p>
              {item.status && <Badge tone={item.tone || 'slate'}>{item.status}</Badge>}
            </div>
            {item.meta && (
              <p className="mt-0.5 text-xs text-slate-500">
                {dateTime && (typeof dateTime === 'string' || dateTime instanceof Date) ? (
                  <time dateTime={dateTime instanceof Date ? dateTime.toISOString() : dateTime}>{item.meta}</time>
                ) : (
                  item.meta
                )}
              </p>
            )}
            {!item.meta && dateTime && (
              <p className="mt-0.5 text-xs text-slate-500">
                <time dateTime={dateTime instanceof Date ? dateTime.toISOString() : dateTime}>{String(dateTime)}</time>
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
