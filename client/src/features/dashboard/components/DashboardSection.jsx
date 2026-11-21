import Card, { CardBody, CardHeader } from '../../../components/ui/Card';
import { EmptyState, ErrorState } from '../../../components/ui/EmptyState';
import { SkeletonRow } from '../../../components/ui/Skeleton';
import { AlertIcon } from './icons';

/**
 * Consistent section shell: loading skeleton, explicit failure + Retry, and a
 * meaningful empty state before any role-specific content is rendered.
 */
export default function DashboardSection({
  title,
  subtitle,
  action,
  result,
  isEmpty = false,
  emptyTitle = 'Nothing to show yet',
  emptyDescription = 'No records are available for this section.',
  emptyAction,
  loadingRows = 4,
  children,
  className = '',
  bodyClassName = '',
}) {
  const loading = Boolean(result?.loading);
  const error = result?.error || null;
  const skipped = Boolean(result?.skipped);

  return (
    <Card className={className}>
      {(title || subtitle || action) && <CardHeader title={title} subtitle={subtitle} action={action} />}
      <CardBody className={bodyClassName}>
        {loading ? (
          <SkeletonRow rows={loadingRows} />
        ) : error ? (
          <ErrorState
            title="Section unavailable"
            message={error}
            onRetry={typeof result.retry === 'function' ? result.retry : undefined}
          />
        ) : skipped ? (
          <EmptyState
            icon={<AlertIcon className="h-6 w-6" />}
            title="Not applicable yet"
            description={emptyDescription}
            action={emptyAction}
          />
        ) : isEmpty ? (
          <EmptyState icon={<AlertIcon className="h-6 w-6" />} title={emptyTitle} description={emptyDescription} action={emptyAction} />
        ) : (
          children
        )}
      </CardBody>
    </Card>
  );
}
