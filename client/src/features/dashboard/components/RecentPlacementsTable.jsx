import { Link } from 'react-router-dom';
import Card, { CardBody, CardHeader } from '../../../components/ui/Card';
import StatusBadge from '../../../components/ui/StatusBadge';
import { EmptyState, ErrorState } from '../../../components/ui/EmptyState';
import { SkeletonRow } from '../../../components/ui/Skeleton';
import { ArrowRightIcon } from './icons';
import { listRows, listTotal, organizationName, studentName } from '../utils/data';

/** Recent placements table. Totals come from `meta.total`, never page length. */
export default function RecentPlacementsTable({
  result,
  title = 'Recent placements',
  subtitle,
  viewAllTo = '/placements',
  detailTo = (placement) => `/placements/${placement.id}`,
  limit = 8,
  showStudent = true,
  showDepartment = true,
}) {
  const rows = listRows(result);
  const total = listTotal(result);
  const subtitleText =
    subtitle ||
    (total === null
      ? 'The most recently created placement records.'
      : `Showing ${rows.length} of ${total.toLocaleString()} placement${total === 1 ? '' : 's'}.`);

  return (
    <Card>
      <CardHeader
        title={title}
        subtitle={subtitleText}
        action={
          viewAllTo ? (
            <Link to={viewAllTo} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700">
              View all <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          ) : null
        }
      />
      <CardBody>
        {result?.loading ? (
          <SkeletonRow rows={5} />
        ) : result?.error ? (
          <ErrorState
            title="Recent placements unavailable"
            message={result.error}
            onRetry={typeof result.retry === 'function' ? result.retry : undefined}
          />
        ) : rows.length === 0 ? (
          <EmptyState
            title="No placements yet"
            description="Placement records will appear here as soon as they are created in this scope."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  {showStudent && <th scope="col" className="px-2 py-2 font-semibold">Student</th>}
                  <th scope="col" className="px-2 py-2 font-semibold">Organization</th>
                  {showDepartment && <th scope="col" className="px-2 py-2 font-semibold">Department</th>}
                  <th scope="col" className="px-2 py-2 font-semibold">Status</th>
                  <th scope="col" className="px-2 py-2"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.slice(0, limit).map((placement) => (
                  <tr key={placement.id} className="transition hover:bg-slate-50">
                    {showStudent && (
                      <td className="px-2 py-2.5 font-medium text-slate-800">{studentName(placement) || '—'}</td>
                    )}
                    <td className="px-2 py-2.5 text-slate-600">{organizationName(placement) || '—'}</td>
                    {showDepartment && (
                      <td className="px-2 py-2.5 text-slate-600">{placement.department?.name || '—'}</td>
                    )}
                    <td className="px-2 py-2.5"><StatusBadge status={placement.status} /></td>
                    <td className="px-2 py-2.5 text-right">
                      <Link to={detailTo(placement)} className="text-xs font-medium text-brand-700">
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
