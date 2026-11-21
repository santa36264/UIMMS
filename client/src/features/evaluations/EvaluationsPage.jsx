import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listEvaluations } from './api';
import { useAuthStore } from '../../stores/authStore';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import { Select } from '../../components/ui/Form';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { EVALUATION_TYPES, EVALUATION_STATUSES, humanizeStatus } from '../../constants';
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
  const hasFilters = Boolean(params.evaluationType || params.status);

  return (
    <div>
      <PageHeader
        title="Evaluations"
        subtitle={canCreate
          ? 'Create, score and track evaluations you are responsible for.'
          : 'Track the progress and outcome of student evaluations.'}
        actions={canCreate ? (
          <Button variant="brand" onClick={() => setCreateOpen(true)}>New evaluation</Button>
        ) : null}
      />

      <Card className="mb-4">
        <CardHeader title="Filters" subtitle="Type reflects who prepared the evaluation; status follows the review workflow." />
        <CardBody className="grid gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end">
          <Select
            label="Type"
            className="w-full"
            value={params.evaluationType || ''}
            onChange={(e) => setFilter({ evaluationType: e.target.value || undefined })}
          >
            <option value="">All types</option>
            {EVALUATION_TYPES.map((t) => <option key={t} value={t}>{humanizeStatus(t)}</option>)}
          </Select>
          <Select
            label="Status"
            className="w-full"
            value={params.status || ''}
            onChange={(e) => setFilter({ status: e.target.value || undefined })}
          >
            <option value="">All statuses</option>
            {EVALUATION_STATUSES.map((s) => <option key={s} value={s}>{humanizeStatus(s)}</option>)}
          </Select>
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              className="self-end"
              onClick={() => setFilter({ evaluationType: undefined, status: undefined })}
            >
              Clear filters
            </Button>
          )}
        </CardBody>
      </Card>

      {error && (
        <div className="mb-4">
          <ErrorState message={getErrorMessage(error)} onRetry={() => refresh()} />
        </div>
      )}

      <Card>
        <CardHeader
          title="Evaluation records"
          subtitle={loading
            ? 'Loading evaluations…'
            : `${meta.total ?? data.length} evaluation${meta.total === 1 ? '' : 's'} matching the current filters`}
        />
        <CardBody className="p-0 sm:p-0">
          {loading ? (
            <div className="px-5 py-4"><SkeletonRow rows={6} /></div>
          ) : data.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No evaluations"
                description={hasFilters
                  ? 'No evaluations match the current filters. Try a different type or status.'
                  : canCreate
                    ? 'Start a draft evaluation to begin scoring.'
                    : 'No evaluations are available to you yet.'}
                action={canCreate && !hasFilters ? (
                  <Button variant="brand" onClick={() => setCreateOpen(true)}>New evaluation</Button>
                ) : null}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th scope="col" className="px-2 py-2 font-medium">Type</th>
                    <th scope="col" className="px-2 py-2 font-medium">Template</th>
                    <th scope="col" className="px-2 py-2 font-medium">Total</th>
                    <th scope="col" className="px-2 py-2 font-medium">Status</th>
                    <th scope="col" className="px-2 py-2 font-medium">Created</th>
                    <th scope="col" className="px-2 py-2 font-medium"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((e) => (
                    <tr key={e.id} className="transition hover:bg-brand-50/30">
                      <td className="px-2 py-2.5 font-medium text-slate-800">{humanizeStatus(e.evaluationType)}</td>
                      <td className="px-2 py-2.5 text-slate-600">{e.evaluationTemplate?.name || '—'}</td>
                      <td className="px-2 py-2.5 tabular-nums text-slate-700">{e.totalScore ?? '—'}</td>
                      <td className="px-2 py-2.5"><StatusBadge status={e.status} /></td>
                      <td className="px-2 py-2.5 text-slate-500">{formatDateTime(e.createdAt)}</td>
                      <td className="px-2 py-2.5">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => navigate(`/placements/${e.placementId}`)}
                            aria-label={`View placement for this ${humanizeStatus(e.evaluationType).toLowerCase()} evaluation`}
                          >
                            Placement
                          </Button>
                          <Button variant="brand" size="sm" onClick={() => navigate(`/evaluations/${e.id}`)}>
                            Open
                          </Button>
                        </div>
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
