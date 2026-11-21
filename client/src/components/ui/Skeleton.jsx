export default function Skeleton({ className = '', animate = true }) {
  return (
    <div
      className={`rounded-md ${animate ? 'ui-skeleton' : 'bg-slate-200'} ${className}`}
      aria-hidden="true"
    />
  );
}

/**
 * Loading placeholder. `columns` accepts a number (default 3) or an array of
 * Tailwind width classes for precise table-shaped layouts.
 */
export function SkeletonRow({ rows = 6, columns = 3, className = '', label = 'Loading' }) {
  const columnCount = Math.max(1, columns);
  const widths = Array.isArray(columns)
    ? columns
    : Array.from({ length: columnCount }, (_, index) =>
        index === columnCount - 1 && columnCount > 1 ? 'w-16' : index === 0 ? 'w-1/3' : 'w-1/4',
      );

  return (
    <div className={`space-y-3 py-2 ${className}`} role="status" aria-label={label}>
      <span className="sr-only">{label}…</span>
      {Array.from({ length: Math.max(1, rows) }).map((_, rowIndex) => (
        <div key={rowIndex} className="flex flex-wrap items-center gap-4" aria-hidden="true">
          {widths.map((width, columnIndex) => (
            <Skeleton
              key={columnIndex}
              className={`h-4 ${width} ${columnIndex === widths.length - 1 && widths.length > 1 ? 'ml-auto' : ''}`}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
