import { useNavigate } from 'react-router-dom';
import { listMyAssignments } from './api';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import StatusBadge from '../../components/ui/StatusBadge';
import Button from '../../components/ui/Button';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';

export default function MyAssignmentsPage() {
  const navigate = useNavigate();
  const { data, meta, loading, error, setPage, refresh } = usePagedList(
    (p) => listMyAssignments(p),
    { defaultParams: { limit: 10 } }
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="My assignments"
        subtitle="Placements you are supervising as an academic supervisor. Open a placement to view its progress and details."
      />

      {error && (
        <div className="mb-4">
          <ErrorState message={getErrorMessage(error)} onRetry={() => refresh()} />
        </div>
      )}

      <Card>
        <CardHeader
          title="Assigned placements"
          subtitle={loading ? 'Loading assignments…' : `${meta.total ?? data.length} assignment${(meta.total ?? data.length) === 1 ? '' : 's'} found`}
        />
        <CardBody>
          {loading ? (
            <SkeletonRow rows={6} />
          ) : data.length === 0 ? (
            <EmptyState title="No assignments" description="You have no active assignments yet." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Placements assigned to you for supervision</caption>
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th scope="col" className="px-2 py-2 font-medium">Student</th>
                    <th scope="col" className="px-2 py-2 font-medium">Student ID</th>
                    <th scope="col" className="px-2 py-2 font-medium">Organization</th>
                    <th scope="col" className="px-2 py-2 font-medium">Department</th>
                    <th scope="col" className="px-2 py-2 font-medium">Status</th>
                    <th scope="col" className="px-2 py-2 font-medium"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((a) => (
                    <tr
                      key={a.id}
                      tabIndex={0}
                      className="cursor-pointer hover:bg-slate-50 focus:outline-none focus-visible:bg-indigo-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
                      onClick={() => navigate(`/placements/${a.placementId}`)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          navigate(`/placements/${a.placementId}`);
                        }
                      }}
                      aria-label={`View placement for ${a.placement.student.user.firstName} ${a.placement.student.user.lastName}`}
                    >
                      <td className="px-2 py-2.5 font-medium text-slate-800">
                        {a.placement.student.user.firstName} {a.placement.student.user.lastName}
                      </td>
                      <td className="px-2 py-2.5 text-slate-600">{a.placement.student.studentId}</td>
                      <td className="px-2 py-2.5 text-slate-600">{a.placement.organization.name}</td>
                      <td className="px-2 py-2.5 text-slate-600">{a.placement.department.name}</td>
                      <td className="px-2 py-2.5"><StatusBadge status={a.status} /></td>
                      <td className="px-2 py-2.5 text-right">
                        <Button variant="secondary" size="sm" onClick={() => navigate(`/placements/${a.placementId}`)}>
                          View placement
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPageChange={setPage} />
    </div>
  );
}