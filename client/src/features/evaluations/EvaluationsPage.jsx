import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listEvaluations } from './api';
import { useAuthStore } from '../../stores/authStore';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import { Select } from '../../components/ui/Form';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { EVALUATION_TYPES, EVALUATION_STATUSES } from '../../constants';
import CreateEvaluationModal from './CreateEvaluationModal';

export default function EvaluationsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const canCreate = user?.roles?.some((r) => ['COMPANY_SUPERVISOR', 'ACADEMIC_SUPERVISOR'].includes(r));

  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listEvaluations(p),
    { defaultParams: { limit: 10 } }
  );

  const [createOpen, setCreateOpen] = useState(false);

  return (
    <div>
      <PageHeader
        title="Evaluations"
        subtitle="Student performance evaluations by supervisors."
        actions={canCreate ? <Button onClick={() => setCreateOpen(true)}>New evaluation</Button> : null}
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select className="w-44" value={params.evaluationType || ''} onChange={(e) => setFilter({ evaluationType: e.target.value || undefined })}>
          <option value="">All types</option>
          {EVALUATION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </Select>
        <Select className="w-44" value={params.status || ''} onChange={(e) => setFilter({ status: e.target.value || undefined })}>
          <option value="">All statuses</option>
          {EVALUATION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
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
            <EmptyState title="No evaluations" description="No evaluations match the current filters." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-2 py-2 font-medium">Type</th>
                    <th className="px-2 py-2 font-medium">Template</th>
                    <th className="px-2 py-2 font-medium">Total</th>
                    <th className="px-2 py-2 font-medium">Status</th>
                    <th className="px-2 py-2 font-medium">Created</th>
                    <th className="px-2 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((e) => (
                    <tr key={e.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/evaluations/${e.id}`)}>
                      <td className="px-2 py-2.5 font-medium text-slate-800">{e.evaluationType}</td>
                      <td className="px-2 py-2.5 text-slate-600">{e.evaluationTemplate?.name || '—'}</td>
                      <td className="px-2 py-2.5 text-slate-700">{e.totalScore ?? '—'}</td>
                      <td className="px-2 py-2.5"><StatusBadge status={e.status} /></td>
                      <td className="px-2 py-2.5 text-slate-500">{formatDateTime(e.createdAt)}</td>
                      <td className="px-2 py-2.5 text-right">
                        <button
                          type="button"
                          className="text-xs text-indigo-600 hover:text-indigo-700"
                          onClick={(ev) => { ev.stopPropagation(); navigate(`/placements/${e.placementId}`); }}
                        >
                          Placement
                        </button>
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

      <CreateEvaluationModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => refresh()}
      />
    </div>
  );
}