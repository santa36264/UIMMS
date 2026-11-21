import { Link } from 'react-router-dom';
import StatusBadge from '../../../components/ui/StatusBadge';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ArrowRightIcon } from './icons';

/**
 * Generic real-row list. Renderers are supplied by each dashboard so no
 * invented fields are required.
 */
export default function EntityList({
  rows = [],
  primary,
  secondary,
  status,
  to,
  rowKey = (row, index) => row?.id || index,
  emptyTitle = 'No records yet',
  emptyDescription = 'Records will appear here once they exist.',
  limit = 6,
}) {
  if (!rows.length) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="divide-y divide-slate-100">
      {rows.slice(0, limit).map((row, index) => {
        const href = typeof to === 'function' ? to(row) : to;
        const content = (
          <div className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-800">
                {typeof primary === 'function' ? primary(row) : primary || '—'}
              </p>
              {(secondary || status) && (
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {typeof secondary === 'function' ? secondary(row) : secondary}
                </p>
              )}
            </div>
            {status !== undefined && status !== null && (
              <div className="shrink-0">
                {typeof status === 'function' ? status(row) : typeof status === 'string' ? <StatusBadge status={status} /> : status}
              </div>
            )}
            {href && <ArrowRightIcon className="h-4 w-4 shrink-0 text-slate-400" />}
          </div>
        );

        return href ? (
          <Link key={rowKey(row, index)} to={href} className="block transition hover:bg-slate-50">
            {content}
          </Link>
        ) : (
          <div key={rowKey(row, index)}>{content}</div>
        );
      })}
    </div>
  );
}
