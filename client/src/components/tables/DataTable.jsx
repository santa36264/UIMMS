import { EmptyState, ErrorState } from '../ui/EmptyState';
import { SkeletonRow } from '../ui/Skeleton';
import Pagination from '../ui/Pagination';
import { SortIcon } from '../icons';

/**
 * Reusable DataTable.
 *
 * - consistent loading / empty / error states
 * - pagination (page size aware)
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
  getRowKey,
  caption,
  ariaLabel = 'Data table',
  tableClassName = '',
  rowClassName = '',
  className = '',
}) {
  const canSort = (key) => sortAllowlist.includes(key);
  const keyFor = (row, index) => (getRowKey ? getRowKey(row, index) : row?.[rowKey]) ?? index;

  const toggleSort = (key) => {
    if (!onSortChange || !canSort(key)) return;
    if (sortBy !== key) onSortChange(key, 'asc');
    else if (sortDir === 'asc') onSortChange(key, 'desc');
    else onSortChange(null, null);
  };

  const pagination = (
    <Pagination
      page={page}
      totalPages={totalPages}
      total={total}
      onPageChange={onPageChange}
      pageSize={pageSize}
    />
  );

  if (error) {
    return <ErrorState title="Failed to load data" message={error} onRetry={onRetry} />;
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonRow rows={5} columns={Math.max(1, columns.length + (rowActions ? 1 : 0))} label="Loading rows" />
        {pagination}
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className={className}>
        <EmptyState
          icon={emptyState.icon}
          title={emptyState.title}
          description={emptyState.description}
          action={emptyState.action}
        />
      </div>
    );
  }

  return (
    <div className={className}>
      {/* Desktop / tablet table */}
      <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white sm:block">
        <table className={`w-full text-left text-sm ${tableClassName}`}>
          <caption className="sr-only">{caption || ariaLabel}</caption>
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              {columns.map((col) => {
                const sortable = Boolean(col.sortable) && canSort(col.key);
                const ariaSort = sortable
                  ? sortBy === col.key
                    ? sortDir === 'desc' ? 'descending' : 'ascending'
                    : 'none'
                  : undefined;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={ariaSort}
                    className={`px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-slate-600 ${
                      col.align === 'right' ? 'text-right' : ''
                    } ${col.headerClassName || ''}`}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        aria-label={`Sort by ${typeof col.header === 'string' ? col.header : col.key}`}
                        className="group inline-flex items-center gap-1 rounded text-brand-700 transition-colors hover:text-brand-800 ui-focus"
                      >
                        {col.header}
                        <span aria-hidden="true" className="text-[11px] leading-none text-slate-400">
                          {sortBy === col.key ? (sortDir === 'asc' ? '▲' : '▼') : <SortIcon className="h-3 w-3" />}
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
            {rows.map((row, index) => (
              <tr key={keyFor(row, index)} className={`transition-colors hover:bg-slate-50/70 ${rowClassName}`}>
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3 align-middle text-slate-700 ${col.align === 'right' ? 'text-right' : ''} ${col.cellClassName || ''}`}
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

      {/* Mobile card fallback. CSS `display:none` keeps the inactive
          representation out of the accessibility tree. */}
      <div className="sm:hidden" data-no-print>
        {rows.map((row, index) => (
          <div key={keyFor(row, index)} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            {mobileRow ? (
              mobileRow(row)
            ) : (
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  {columns.map((col) => (
                    <div key={col.key} className="text-sm text-slate-700">
                      <span className="mr-1 text-[11px] font-medium uppercase tracking-wide text-slate-500">{col.header}</span>
                      {col.render ? col.render(row) : row?.[col.key]}
                    </div>
                  ))}
                </div>
                {rowActions && <div className="flex shrink-0 flex-wrap justify-end gap-1">{rowActions(row)}</div>}
              </div>
            )}
          </div>
        ))}
      </div>

      {pagination}
    </div>
  );
}
