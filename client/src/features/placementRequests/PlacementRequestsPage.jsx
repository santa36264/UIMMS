import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listPlacementRequests } from './api';
import PlacementRequestFormModal from './PlacementRequestFormModal';
import { useAuthStore } from '../../stores/authStore';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody } from '../../components/ui/Card';
import StatusBadge from '../../components/ui/StatusBadge';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import { Select } from '../../components/ui/Form';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { REQUEST_STATUSES } from '../../constants';

export default function PlacementRequestsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const isStudent = user?.roles?.includes('STUDENT');
  const isManager = user?.roles?.some((r) => ['COORDINATOR', 'HOD'].includes(r));

  const [formOpen, setFormOpen] = useState(false);
  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listPlacementRequests(p),
    { defaultParams: { limit: 10 } }
  );

  return (
    <div>
      <PageHeader
        title={isStudent ? 'My placement requests' : 'Placement requests'}
        subtitle={
          isStudent
            ? 'Request a placement with an organization you found.'
            : 'Review and decide on student placement requests.'
        }
        actions={
          isStudent && (
            <Button onClick={() => setFormOpen(true)}>New request</Button>
          )
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select
          className="w-44"
          value={params.status || ''}
          onChange={(e) => setFilter({ status: e.target.value || undefined })}
        >
          <option value="">All statuses</option>
          {REQUEST_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </Select>
      </div>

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
            <EmptyState
              title="No placement requests"
              description={isStudent ? 'Create your first placement request to get started.' : 'No requests match the current filters.'}
              action={isStudent ? <Button onClick={() => setFormOpen(true)}>New request</Button> : null}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    {isManager && <th className="px-2 py-2 font-medium">Student</th>}
                    {isManager && <th className="px-2 py-2 font-medium">Student ID</th>}
                    {isManager && <th className="px-2 py-2 font-medium">Department</th>}
                    <th className="px-2 py-2 font-medium">Organization</th>
                    <th className="px-2 py-2 font-medium">Status</th>
                    <th className="px-2 py-2 font-medium">{isManager ? 'Submitted' : 'Created'}</th>
                    <th className="px-2 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((r) => (
                    <tr
                      key={r.id}
                      className="cursor-pointer hover:bg-slate-50"
                      onClick={() => navigate(`/placement-requests/${r.id}`)}
                    >
                      {isManager && (
                        <td className="px-2 py-2.5">
                          <p className="font-medium text-slate-800">
                            {r.student?.user
                              ? `${r.student.user.firstName} ${r.student.user.lastName}`
                              : '—'}
                          </p>
                          <p className="text-xs text-slate-400">{r.student?.user?.email || ''}</p>
                        </td>
                      )}
                      {isManager && (
                        <td className="px-2 py-2.5 text-slate-600 font-mono text-xs">
                          {r.student?.studentId || '—'}
                        </td>
                      )}
                      {isManager && (
                        <td className="px-2 py-2.5 text-slate-600">
                          {r.requestedDepartment?.name || r.student?.department?.name || '—'}
                          {r.requestedDepartment?.code
                            ? <span className="ml-1 text-xs text-slate-400">({r.requestedDepartment.code})</span>
                            : null}
                        </td>
                      )}
                      {!isManager && (
                        <td className="px-2 py-2.5 text-slate-600">You</td>
                      )}
                      <td className="px-2 py-2.5 text-slate-700 font-medium">
                        {r.organization?.name || r.organizationId?.slice(0, 8) + '…' || '—'}
                      </td>
                      <td className="px-2 py-2.5">
                        <StatusBadge status={r.status} />
                      </td>
                      <td className="px-2 py-2.5 text-slate-500">
                        {r.submittedAt ? formatDateTime(r.submittedAt) : formatDateTime(r.createdAt)}
                      </td>
                      <td className="px-2 py-2.5 text-right text-xs text-indigo-600">View</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPageChange={setPage} />

      <PlacementRequestFormModal open={formOpen} onClose={() => setFormOpen(false)} onSaved={() => { setFormOpen(false); refresh(); }} />
    </div>
  );
}