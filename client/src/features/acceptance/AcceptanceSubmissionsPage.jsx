import { useNavigate } from 'react-router-dom';
import { listAcceptanceSubmissions } from './api';
import { useAuthStore } from '../../stores/authStore';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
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
    <div className="space-y-4">
      <PageHeader
        title="Acceptance submissions"
        subtitle="Acceptance documents uploaded by students and reviewed by coordinators or HODs. Open a row to review the related placement."
      />

      {error && (
        <div className="mb-4">
          <ErrorState message={getErrorMessage(error)} onRetry={() => refresh()} />
        </div>
      )}

      <Card>
        <CardHeader
          title="Submitted documents"
          subtitle={loading ? 'Loading submissions…' : `${meta.total ?? data.length} submission${(meta.total ?? data.length) === 1 ? '' : 's'} found`}
        />
        <CardBody>
          {loading ? (
            <SkeletonRow rows={6} />
          ) : data.length === 0 ? (
            <EmptyState title="No acceptance submissions" description="No documents have been uploaded yet." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Acceptance submissions</caption>
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th scope="col" className="px-2 py-2 font-medium">Student</th>
                    <th scope="col" className="px-2 py-2 font-medium">Organization</th>
                    <th scope="col" className="px-2 py-2 font-medium">File</th>
                    <th scope="col" className="px-2 py-2 font-medium">Acceptance</th>
                    <th scope="col" className="px-2 py-2 font-medium">Uploaded</th>
                    <th scope="col" className="px-2 py-2 font-medium"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((d) => (
                    <tr
                      key={d.id}
                      tabIndex={0}
                      className="cursor-pointer hover:bg-slate-50 focus:outline-none focus-visible:bg-indigo-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
                      onClick={() => navigate(`/placements/${d.placementId}`)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          navigate(`/placements/${d.placementId}`);
                        }
                      }}
                      aria-label={`Review acceptance document ${d.fileName}`}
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
                        <Button variant="secondary" size="sm" onClick={() => navigate(`/placements/${d.placementId}`)}>
                          Review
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