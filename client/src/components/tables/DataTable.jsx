import { EmptyState, ErrorState } from '../ui/EmptyState';
import { SkeletonRow } from '../ui/Skeleton';
import Pagination from '../ui/Pagination';

/**
 * Reusable DataTable (Master Fixation, §24).
 *
 * - consistent loading / empty / error states
 * - pagination
 * - row actions
 * - responsive: horizontal scroll on small screens + optional mobile-card fallback
 * - optional server-side sorting, restricted to an explicit API allowlist:
 *   a sortable column is only actionable when its key is in `sortAllowlist`;
 *   anything else is ignored and never injected into the query string.
 */
export default function DataTable({
  columns = [],
  rows = [],
  loading = false,
  error = null,
  onRetry,
  emptyState = { icon: null, title: 'Nothing here yet' },
  page,
  totalPages,
  total,
  onPageChange,
  pageSize = 10,
  sortBy,
  sortDir,
  onSortChange,
  sortAllowlist = [],
  rowActions,
  mobileRow,
  rowKey = 'id',
  className = '',
}) {
  const canSort = (key) => sortAllowlist.includes(key);

  const toggleSort = (key) => {
    if (!onSortChange || !canSort(key)) return;
    if (sortBy !== key) onSortChange(key, 'asc');
    else if (sortDir === 'asc') onSortChange(key, 'desc');
    else onSortChange(null, null);
  };

  if (error) {
    return <ErrorState title="Failed to load data" message={error} onRetry={onRetry} />;
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonRow rows={5} />
        <Pagination page={page} totalPages={totalPages} total={total} onPageChange={onPageChange} />
      </div>
    );
  }

  const showEmpty = rows.length === 0;

  return (
    <div className={className}>
      {showEmpty ? (
        <EmptyState icon={emptyState.icon} title={emptyState.title} description={emptyState.description} action={emptyState.action} />
      ) : (
        <>
          {/* Desktop / tablet table */}
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  {columns.map((col) => {
                    const sortable = Boolean(col.sortable) && canSort(col.key);
                    return (
                      <th
                        key={col.key}
                        scope="col"
                        className={`px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-600 ${
                          col.align === 'right' ? 'text-right' : ''
                        } ${col.headerClassName || ''}`}
                      >
                        {sortable ? (
                          <button
                            type="button"
                            onClick={() => toggleSort(col.key)}
                            className="group inline-flex items-center gap-1 hover:text-indigo-700 focus:outline-none focus:text-indigo-700"
                          >
                            {col.header}
                            <span aria-hidden="true" className="text-[10px] leading-none text-slate-400">
                              {sortBy === col.key ? (sortDir === 'asc' ? '▲' : '▼') : '↕'}
                            </span>
                          </button>
                        ) : (
                          col.header
                        )}
                      </th>
                    );
                  })}
                  {rowActions && <th scope="col" className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-wide text-slate-600" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row?.[rowKey]} className="hover:bg-slate-50">
                    {columns.map((col) => (
                      <td
                        key={col.key}
                        className={`px-4 py-3 align-middle text-slate-700 ${col.align === 'right' ? 'text-right' : ''}`}
                      >
                        {col.render ? col.render(row) : row?.[col.key]}
                      </td>
                    ))}
                    {rowActions && (
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1">{rowActions(row)}</div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile card fallback */}
          <div className="sm:hidden">
            {mobileRow
              ? rows.map((row) => (
                  <div key={row?.[rowKey]} className="border-b border-slate-100 py-3 last:border-0">
                    {mobileRow(row)}
                  </div>
                ))
              : rows.map((row) => (
                  <div key={row?.[rowKey]} className="border-b border-slate-100 py-3 last:border-0">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        {columns.map((col) => (
                          <div key={col.key} className="truncate text-sm text-slate-700">
                            <span className="mr-1 text-xs font-medium uppercase tracking-wide text-slate-500">{col.header}</span>
                            {col.render ? col.render(row) : row?.[col.key]}
                          </div>
                        ))}
                      </div>
                      {rowActions && <div className="flex shrink-0 gap-1">{rowActions(row)}</div>}
                    </div>
                  </div>
                ))}
          </div>

          <Pagination page={page} totalPages={totalPages} total={total} onPageChange={onPageChange} pageSize={pageSize} />
        </>
      )}
    </div>
  );
}