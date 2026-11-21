import { Link } from 'react-router-dom';
import Skeleton from '../../../components/ui/Skeleton';
import { METRIC_TONES } from '../theme';
import { ArrowRightIcon } from './icons';

const COLUMN_CLASSES = {
  3: 'sm:grid-cols-2 lg:grid-cols-3',
  4: 'sm:grid-cols-2 lg:grid-cols-4',
  6: 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6',
};

function MetricCard({ metric }) {
  const unavailable = metric.value === null || metric.value === undefined;
  const tone = unavailable ? METRIC_TONES.muted : METRIC_TONES[metric.tone] || METRIC_TONES.navy;
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{metric.label}</p>
        {metric.icon && <span className={`shrink-0 ${tone}`}>{metric.icon}</span>}
      </div>
      <p className={`mt-2 text-2xl font-semibold tabular-nums ${tone}`}>
        {unavailable ? 'Unavailable' : metric.value}
      </p>
      {metric.hint && <p className="mt-1 text-xs text-slate-500">{metric.hint}</p>}
      {metric.to && !unavailable && (
        <p className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand-600">
          View details <ArrowRightIcon className="h-3.5 w-3.5" />
        </p>
      )}
    </>
  );

  const className =
    'block h-full rounded-lg border border-slate-200 border-t-2 border-t-brand-600 bg-white p-4 shadow-card';

  return metric.to && !unavailable ? (
    <Link to={metric.to} className={`${className} transition hover:shadow-lift`}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** Metric cards with a real "Unavailable" state for failed sources. */
export default function MetricGrid({ metrics = [], loading = false, columns = 4 }) {
  if (loading) {
    return (
      <div className={`grid gap-4 ${COLUMN_CLASSES[columns] || COLUMN_CLASSES[4]}`}>
        {Array.from({ length: Math.min(metrics.length || columns, 6) }).map((_, index) => (
          <div key={index} className="rounded-lg border border-slate-200 bg-white p-4 shadow-card">
            <Skeleton className="h-3 w-2/3" />
            <Skeleton className="mt-3 h-7 w-1/2" />
            <Skeleton className="mt-2 h-3 w-1/3" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={`grid gap-4 ${COLUMN_CLASSES[columns] || COLUMN_CLASSES[4]}`}>
      {metrics.map((metric) => (
        <MetricCard key={metric.label} metric={metric} />
      ))}
    </div>
  );
}
