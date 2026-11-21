import { Link } from 'react-router-dom';
import Card, { CardBody, CardHeader } from '../../../components/ui/Card';
import { EmptyState, ErrorState } from '../../../components/ui/EmptyState';
import { SkeletonRow } from '../../../components/ui/Skeleton';
import { attentionCounts } from '../utils/data';
import { AlertIcon } from './icons';

const ITEMS = [
  {
    key: 'noRecentActivity',
    label: 'No recent activity',
    hint: 'Latest logged activity is older than the configured cadence.',
    to: '/daily-activities',
  },
  {
    key: 'pendingReports',
    label: 'Pending reports',
    hint: 'No weekly report has reached a terminal state for the period.',
    to: '/weekly-reports',
  },
  {
    key: 'returnedReports',
    label: 'Returned reports',
    hint: 'Weekly reports returned for correction.',
    to: '/weekly-reports',
  },
];

/** Server-scoped attention summary; never computed from fetched page rows. */
export default function AttentionPanel({ result, title = 'Attention required', subtitle }) {
  return (
    <Card>
      <CardHeader title={title} subtitle={subtitle} />
      <CardBody>
        {result?.loading ? (
          <SkeletonRow rows={3} />
        ) : result?.error ? (
          <ErrorState
            title="Attention data unavailable"
            message={result.error}
            onRetry={typeof result.retry === 'function' ? result.retry : undefined}
          />
        ) : (
          (() => {
            const counts = attentionCounts(result);
            if (!counts) {
              return (
                <EmptyState
                  title="Attention data unavailable"
                  description="The server did not return a valid attention summary."
                  action={
                    typeof result?.retry === 'function' ? (
                      <button type="button" className="text-sm font-medium text-brand-700" onClick={result.retry}>
                        Retry
                      </button>
                    ) : null
                  }
                />
              );
            }
            if (counts.total === 0) {
              return (
                <EmptyState
                  icon={<AlertIcon className="h-6 w-6" />}
                  title="Nothing needs attention"
                  description="No active placements in this scope are flagged by the reporting policy."
                />
              );
            }
            return (
              <>
                <div className="grid gap-2 sm:grid-cols-3">
                  {ITEMS.map((item) => (
                    <Link
                      key={item.key}
                      to={item.to}
                      className="rounded-md border border-slate-200 px-3 py-2.5 transition hover:border-brand-300 hover:bg-brand-50/60"
                    >
                      <p className="text-2xl font-semibold tabular-nums text-brand-700">{counts[item.key]}</p>
                      <p className="mt-0.5 text-xs font-semibold text-slate-700">{item.label}</p>
                      <p className="mt-1 text-[11px] leading-snug text-slate-500">{item.hint}</p>
                    </Link>
                  ))}
                </div>
                {counts.notConfigured !== null && counts.notConfigured > 0 && (
                  <p className="mt-3 text-xs text-slate-500">
                    {counts.notConfigured} active placement(s) have no applicable internship configuration, so they are
                    excluded from these policy-based counts.
                  </p>
                )}
              </>
            );
          })()
        )}
      </CardBody>
    </Card>
  );
}
