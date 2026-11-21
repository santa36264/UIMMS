import { useId } from 'react';
import Card, { CardHeader, CardBody } from '../ui/Card';
import { SkeletonRow } from '../ui/Skeleton';
import { InboxIcon } from '../icons';

/**
 * ChartCard: consistent shell for recharts wrappers. Handles loading and empty
 * datasets so individual charts stay focused on the SVG, and gives every chart
 * an accessible name/description.
 */
export default function ChartCard({
  title,
  subtitle,
  action,
  actions,
  height = 260,
  loading = false,
  hasData = true,
  data,
  emptyMessage = 'No data to display',
  description,
  ariaLabel,
  children,
  className = '',
}) {
  const generatedId = useId();
  const descriptionId = `chart-desc-${generatedId}`;
  const hasContent = data ? data.length > 0 : hasData;
  const label = ariaLabel || (typeof title === 'string' ? title : 'Chart');
  const text = description || subtitle || `${label} visualization`;

  return (
    <Card className={className}>
      {title && <CardHeader title={title} subtitle={subtitle} action={action ?? actions} />}
      <CardBody>
        <p id={descriptionId} className="sr-only">{text}</p>
        {loading ? (
          <div style={{ height }} className="flex items-center" role="status" aria-label={`${label} loading`}>
            <SkeletonRow rows={3} columns={4} />
          </div>
        ) : !hasContent ? (
          <div style={{ height }} className="flex flex-col items-center justify-center text-center">
            <InboxIcon className="mb-2 h-6 w-6 text-slate-300" />
            <p className="text-sm text-slate-400">{emptyMessage}</p>
          </div>
        ) : (
          <div
            style={{ height }}
            className="w-full"
            role="img"
            aria-label={label}
            aria-describedby={descriptionId}
          >
            {children}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
