import Card, { CardBody, CardHeader } from '../../../components/ui/Card';
import Badge from '../../../components/ui/Badge';
import { EmptyState, ErrorState } from '../../../components/ui/EmptyState';
import { SkeletonRow } from '../../../components/ui/Skeleton';
import { formatDate } from '../../../utils/format';

/** Student-facing, server-resolved reporting policy for their own placement. */
export default function ReportingRequirements({ result }) {
  return (
    <Card>
      <CardHeader title="Reporting requirements" subtitle="Resolved from your active placement" />
      <CardBody>
        {result?.loading ? (
          <SkeletonRow rows={3} />
        ) : result?.error ? (
          <ErrorState
            title="Requirements unavailable"
            message={result.error}
            onRetry={typeof result.retry === 'function' ? result.retry : undefined}
          />
        ) : (
          (() => {
            const data = result?.data;
            if (!data) {
              return (
                <EmptyState
                  title="Requirements unavailable"
                  description="No reporting policy could be resolved for your current placement."
                />
              );
            }
            if (!data.configured) {
              return (
                <EmptyState
                  title="No reporting policy applies"
                  description="Your active placement does not currently have an applicable internship configuration."
                />
              );
            }
            const types = Array.isArray(data.requiredReportTypes) ? data.requiredReportTypes : [];
            return (
              <div className="space-y-3 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Frequency</span>
                  <span className="font-semibold text-slate-800">{data.reportingFrequency || '—'}</span>
                </div>
                {data.name && <p className="text-slate-700">{data.name}</p>}
                <div>
                  <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">Required reports</p>
                  {types.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {types.map((type) => <Badge key={type} tone="slate">{type}</Badge>)}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">No specific report types were configured.</p>
                  )}
                </div>
                <p className="text-xs text-slate-500">
                  Effective {formatDate(data.effectiveFrom)}
                  {data.effectiveTo ? ` – ${formatDate(data.effectiveTo)}` : ' (open ended)'}
                </p>
              </div>
            );
          })()
        )}
      </CardBody>
    </Card>
  );
}
