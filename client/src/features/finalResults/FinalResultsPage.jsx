import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listFinalResults, calculateFinalResult } from './api';
import { listPlacements } from '../placements/api';
import { loadDepartmentOptions } from '../../utils/options';
import { useAuthStore } from '../../stores/authStore';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Select } from '../../components/ui/Form';
import SearchablePicker from '../../components/ui/SearchablePicker';
import StatusBadge from '../../components/ui/StatusBadge';
import { getErrorMessage } from '../../services/api';
import { toastSuccess } from '../../components/ui/Toast';
import { FINAL_RESULT_STATUSES, humanizeStatus } from '../../constants';

export default function FinalResultsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const canCalculate = user?.roles?.some((r) => ['COORDINATOR', 'HOD'].includes(r));
  const isCompanySupervisor = user?.roles?.includes('COMPANY_SUPERVISOR');

  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listFinalResults(p),
    { defaultParams: { limit: 10 } }
  );

  const [departments, setDepartments] = useState([]);
  const [calcOpen, setCalcOpen] = useState(false);
  const [placementId, setPlacementId] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    loadDepartmentOptions().then(setDepartments);
  }, []);

  const openCalc = () => {
    setPlacementId('');
    setErr('');
    setCalcOpen(true);
  };

  const calculate = async () => {
    if (!placementId) {
      setErr('Select a placement.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const result = await calculateFinalResult(placementId);
      toastSuccess(result.status === 'CALCULATED' ? 'Final result calculated' : 'Final result computed');
      setCalcOpen(false);
      refresh();
      navigate(`/final-results/${result.id}`);
    } catch (error) {
      setErr(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const pageHeader = (
    <PageHeader
      title="Final results"
      subtitle={isCompanySupervisor
        ? 'Final results are managed by the university and are not available to company supervisors.'
        : 'Aggregated final grades from evaluations and defense.'}
      actions={canCalculate ? (
        <Button variant="brand" onClick={openCalc}>Calculate result</Button>
      ) : null}
    />
  );

  if (error) {
    return (
      <div>
        {pageHeader}
        <ErrorState message={getErrorMessage(error)} onRetry={() => refresh()} />
      </div>
    );
  }

  return (
    <div>
      {pageHeader}

      {!isCompanySupervisor && (
        <Card className="mb-4">
          <CardHeader title="Filters" subtitle="Filter calculated results by workflow status." />
          <CardBody className="grid gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end">
            <Select
              label="Status"
              className="w-full"
              value={params.status || ''}
              onChange={(e) => setFilter({ status: e.target.value || undefined })}
            >
              <option value="">All statuses</option>
              {FINAL_RESULT_STATUSES.map((s) => <option key={s} value={s}>{humanizeStatus(s)}</option>)}
            </Select>
            {params.status && (
              <Button
                variant="ghost"
                size="sm"
                className="self-end"
                onClick={() => setFilter({ status: undefined })}
              >
                Clear filter
              </Button>
            )}
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader
          title="Final result records"
          subtitle={loading
            ? 'Loading results…'
            : `${meta.total ?? data.length} final ${meta.total === 1 ? 'result' : 'results'} matching the current filters`}
        />
        <CardBody className="p-0 sm:p-0">
          {loading ? (
            <div className="px-5 py-4"><SkeletonRow rows={6} /></div>
          ) : data.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title={isCompanySupervisor ? 'No results to display' : 'No final results yet'}
                description={
                  isCompanySupervisor
                    ? 'Final results are a university matter and are not shown to company supervisors.'
                    : params.status
                      ? 'No final results match this status.'
                      : 'Calculated final results will appear here.'
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th scope="col" className="px-2 py-2 font-medium">Student</th>
                    <th scope="col" className="px-2 py-2 font-medium">Department</th>
                    <th scope="col" className="px-2 py-2 font-medium">Company</th>
                    <th scope="col" className="px-2 py-2 font-medium">Academic</th>
                    <th scope="col" className="px-2 py-2 font-medium">Defense</th>
                    <th scope="col" className="px-2 py-2 font-medium">Final</th>
                    <th scope="col" className="px-2 py-2 font-medium">Status</th>
                    <th scope="col" className="px-2 py-2 font-medium"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((r) => (
                    <tr key={r.id} className="transition hover:bg-brand-50/30">
                      <td className="px-2 py-2.5 font-medium text-slate-800">
                        {r.placement?.student?.user?.firstName} {r.placement?.student?.user?.lastName}
                      </td>
                      <td className="px-2 py-2.5 text-slate-600">{r.placement?.department?.name || '—'}</td>
                      <td className="px-2 py-2.5 tabular-nums text-slate-600">{r.companyScore ?? '—'}</td>
                      <td className="px-2 py-2.5 tabular-nums text-slate-600">{r.academicScore ?? '—'}</td>
                      <td className="px-2 py-2.5 tabular-nums text-slate-600">{r.defenseScore ?? '—'}</td>
                      <td className="px-2 py-2.5 font-semibold tabular-nums text-slate-900">{r.finalScore ?? '—'}</td>
                      <td className="px-2 py-2.5"><StatusBadge status={r.status} /></td>
                      <td className="px-2 py-2.5 text-right">
                        <Button variant="brand" size="sm" onClick={() => navigate(`/final-results/${r.id}`)}>
                          Open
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

      <Modal
        open={calcOpen}
        onClose={() => setCalcOpen(false)}
        title="Calculate final result"
        size="md"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setCalcOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="brand" onClick={calculate} loading={busy}>Calculate</Button>
          </div>
        }
      >
        {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{err}</p>}
        <p className="mb-3 text-sm text-slate-500">
          Uses the active grading configuration from published/reviewed evaluations and completed defenses.
        </p>
        <SearchablePicker
          label="Placement — active or completed"
          name="calc-placement"
          value={placementId}
          onChange={setPlacementId}
          fetcher={(p) => listPlacements(p)}
          baseParams={{ statuses: 'ACTIVE,COMPLETED' }}
          getLabel={(p) =>
            `${p.student?.user?.firstName} ${p.student?.user?.lastName} — ${p.organization?.name || 'Org'}`
          }
          placeholder="Search student or organization…"
        />
      </Modal>
    </div>
  );
}
