import { useNavigate } from 'react-router-dom';
import { listAcceptanceSubmissions } from './api';
import { useAuthStore } from '../../stores/authStore';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import StatusBadge from '../../components/ui/StatusBadge';
import { PersonName } from '../../components/domain/OrgNameCell';
import { formatDateTime, formatBytes } from '../../utils/format';
import { getErrorMessage } from '../../services/api';

export default function AcceptanceSubmissionsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const isManager = user?.roles?.some((r) => ['COORDINATOR', 'HOD'].includes(r));

  const { data, meta, loading, error, setPage, refresh } = usePagedList(
    (p) => listAcceptanceSubmissions(p),
    { defaultParams: { limit: 10 } }
  );

  return (
    <div>
      <PageHeader
        title="Acceptance submissions"
        subtitle="Acceptance documents uploaded by students and company supervisors."
      />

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
            <EmptyState title="No acceptance submissions" description="No documents have been uploaded yet." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-2 py-2 font-medium">Student</th>
                    <th className="px-2 py-2 font-medium">Organization</th>
                    <th className="px-2 py-2 font-medium">File</th>
                    <th className="px-2 py-2 font-medium">Acceptance</th>
                    <th className="px-2 py-2 font-medium">Uploaded</th>
                    <th className="px-2 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((d) => (
                    <tr
                      key={d.id}
                      className="cursor-pointer hover:bg-slate-50"
                      onClick={() => navigate(`/placements/${d.placementId}`)}
                    >
                      <td className="px-2 py-2.5">
                        <PersonName person={d.student?.user} />
                      </td>
                      <td className="px-2 py-2.5 text-slate-700">{d.organization?.name || '—'}</td>
                      <td className="px-2 py-2.5 text-slate-600">
                        {d.fileName} {d.fileSize ? `(${formatBytes(d.fileSize)})` : ''}
                      </td>
                      <td className="px-2 py-2.5">
                        <StatusBadge status={d.acceptanceStatus} />
                      </td>
                      <td className="px-2 py-2.5 text-slate-500">{formatDateTime(d.uploadedAt)}</td>
                      <td className="px-2 py-2.5 text-right">
                        <Button variant="secondary" size="sm">Review</Button>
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