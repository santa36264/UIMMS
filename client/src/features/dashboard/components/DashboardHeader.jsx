import PageHeader from '../../../components/ui/PageHeader';
import Button from '../../../components/ui/Button';
import { RefreshIcon } from './icons';

/** Common role-aware page heading with a single, explicit refresh action. */
export default function DashboardHeader({
  title,
  subtitle,
  roleLabel,
  onRefresh,
  refreshing = false,
  actions = null,
}) {
  return (
    <PageHeader
      title={title}
      subtitle={subtitle}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {roleLabel && (
            <span className="rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
              {roleLabel}
            </span>
          )}
          {actions}
          {onRefresh && (
            <Button variant="secondary" size="sm" onClick={onRefresh} loading={refreshing}>
              <RefreshIcon className="h-4 w-4" />
              Refresh
            </Button>
          )}
        </div>
      }
    />
  );
}
