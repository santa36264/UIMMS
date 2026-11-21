import { Link } from 'react-router-dom';
import { EmptyState } from '../../../components/ui/EmptyState';
import { ArrowRightIcon } from './icons';

/** Compact navigation rows for an operations or quick-access workspace. */
export default function ActionList({ items = [], columns = 1, emptyMessage = 'No actions are available.' }) {
  if (!items.length) {
    return <EmptyState title="No shortcuts available" description={emptyMessage} />;
  }

  return (
    <div className={`grid gap-2 ${columns === 2 ? 'sm:grid-cols-2' : ''}`}>
      {items.map((item) => (
        <Link
          key={item.key || item.label}
          to={item.to}
          className="group flex items-center gap-3 rounded-md border border-slate-200 bg-white px-3 py-2.5 transition hover:border-brand-300 hover:bg-brand-50/60"
        >
          {item.icon && <span className="shrink-0 text-brand-600">{item.icon}</span>}
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-slate-800">{item.label}</span>
            {item.description && <span className="block text-xs text-slate-500">{item.description}</span>}
          </span>
          {item.count !== undefined && item.count !== null && (
            <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-700">
              {item.count}
            </span>
          )}
          <ArrowRightIcon className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:text-brand-600" />
        </Link>
      ))}
    </div>
  );
}
