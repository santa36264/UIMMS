import { useNavigate } from 'react-router-dom';
import { listMyAssignments } from './api';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody } from '../../components/ui/Card';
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
    <div>
      <PageHeader title="My assignments" subtitle="Placements you are supervising as an academic supervisor." />

      {error && (
        <div className="mb-4">
          <ErrorState message={getErrorMessage(error)} onRetry={() => refresh()} />
        </div>
      )}

      <Card>
        <CardBody>
          {loading ? (
            <SkeletonRow rows={6} />
          ) : data.length === 0 ? (
            <EmptyState title="No assignments" description="You have no active assignments yet." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-2 py-2 font-medium">Student</th>
                    <th className="px-2 py-2 font-medium">Student ID</th>
                    <th className="px-2 py-2 font-medium">Organization</th>
                    <th className="px-2 py-2 font-medium">Department</th>
                    <th className="px-2 py-2 font-medium">Status</th>
                    <th className="px-2 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((a) => (
                    <tr key={a.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/placements/${a.placementId}`)}>
                      <td className="px-2 py-2.5 font-medium text-slate-800">
                        {a.placement.student.user.firstName} {a.placement.student.user.lastName}
                      </td>
                      <td className="px-2 py-2.5 text-slate-600">{a.placement.student.studentId}</td>
                      <td className="px-2 py-2.5 text-slate-600">{a.placement.organization.name}</td>
                      <td className="px-2 py-2.5 text-slate-600">{a.placement.department.name}</td>
                      <td className="px-2 py-2.5"><StatusBadge status={a.status} /></td>
                      <td className="px-2 py-2.5 text-right">
                        <Button variant="secondary" size="sm">View placement</Button>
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