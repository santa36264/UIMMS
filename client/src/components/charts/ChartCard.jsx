import Card, { CardHeader, CardBody } from '../ui/Card';
import { SkeletonRow } from '../ui/Skeleton';

/**
 * ChartCard (Master Fixation, §23): consistent shell for recharts wrappers.
 * Handles loading and empty datasets so individual charts stay focused on SVG.
 */
export default function ChartCard({ title, subtitle, action, height = 260, loading = false, hasData = true, emptyMessage = 'No data to display', children, className = '' }) {
  return (
    <Card className={className}>
      {title && <CardHeader title={title} subtitle={subtitle} action={action} />}
      <CardBody>
        {loading ? (
          <div style={{ height }} className="flex items-center">
            <SkeletonRow rows={3} />
          </div>
        ) : !hasData ? (
          <div style={{ height }} className="flex flex-col items-center justify-center text-center">
            <p className="text-sm text-slate-400">{emptyMessage}</p>
          </div>
        ) : (
          <div style={{ height }} className="w-full">
            {children}
          </div>
        )}
      </CardBody>
    </Card>
  );
}