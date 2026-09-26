import { useNavigate } from 'react-router-dom';
import { listPlacements } from './api';
import { useAuthStore } from '../../stores/authStore';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import { Input, Select } from '../../components/ui/Form';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { PLACEMENT_STATUSES } from '../../constants';

export default function PlacementsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const isManager = user?.roles?.some((r) => ['COORDINATOR', 'HOD'].includes(r));
  const isCompanySupervisor = user?.roles?.includes('COMPANY_SUPERVISOR');
  // Managers and company supervisors both supervise specific students, so the
  // student identity and their department are meaningful for them.
  const showStudent = isManager || isCompanySupervisor;

  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listPlacements(p),
    { defaultParams: { limit: 10 } }
  );

  return (
    <div>
      <PageHeader
        title={isManager ? 'Placements' : 'My placements'}
        subtitle={isManager ? 'All internship placements.' : 'Placements linked to your student profile.'}
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Input
          type="search"
          placeholder={isManager ? 'Search student or organization…' : 'Search organization…'}
          className="w-64"
          value={params.search || ''}
          onChange={(e) => setFilter({ search: e.target.value || undefined })}
        />
        <Select
          className="w-52"
          value={params.status || ''}
          onChange={(e) => setFilter({ status: e.target.value || undefined })}
        >
          <option value="">All statuses</option>
          {PLACEMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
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
            <SkeletonRow rows={7} />
          ) : data.length === 0 ? (
            <EmptyState
              title="No placements"
              description={isManager ? 'No placements match the current filters.' : 'No placements yet. Submit a placement request to get started.'}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    {showStudent && <th className="px-2 py-2 font-medium">Student</th>}
                    <th className="px-2 py-2 font-medium">Organization</th>
                    {showStudent && <th className="px-2 py-2 font-medium">Department</th>}
                    <th className="px-2 py-2 font-medium">Start</th>
                    <th className="px-2 py-2 font-medium">Expected end</th>
                    <th className="px-2 py-2 font-medium">Source</th>
                    <th className="px-2 py-2 font-medium">Status</th>
                    <th className="px-2 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((p) => (
                    <tr
                      key={p.id}
                      className="cursor-pointer hover:bg-slate-50"
                      onClick={() => navigate(`/placements/${p.id}`)}
                    >
                      {showStudent && (
                        <td className="px-2 py-2.5">
                          <p className="font-medium text-slate-800">
                            {p.student?.user
                              ? `${p.student.user.firstName} ${p.student.user.lastName}`
                              : p.studentId?.slice(0, 8) + '…'}
                          </p>
                          <p className="text-xs text-slate-400">{p.student?.studentId || ''}</p>
                        </td>
                      )}
                      <td className="px-2 py-2.5 font-medium text-slate-800">
                        {p.organization?.name || p.organizationId?.slice(0, 8) + '…'}
                      </td>
                      {showStudent && (
                        <td className="px-2 py-2.5 text-slate-600">{p.department?.name || '—'}</td>
                      )}
                      <td className="px-2 py-2.5 text-slate-600">{formatDate(p.startDate)}</td>
                      <td className="px-2 py-2.5 text-slate-600">{formatDate(p.expectedEndDate)}</td>
                      <td className="px-2 py-2.5 text-slate-600">{p.placementSource || '—'}</td>
                      <td className="px-2 py-2.5">
                        <StatusBadge status={p.status} />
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
    </div>
  );
}