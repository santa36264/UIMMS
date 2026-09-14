import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listFinalResults, calculateFinalResult } from './api';
import { listPlacements } from '../placements/api';
import { loadDepartmentOptions } from '../../utils/options';
import { useAuthStore } from '../../stores/authStore';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Select } from '../../components/ui/Form';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';
import { FINAL_RESULT_STATUSES } from '../../constants';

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
  const [eligible, setEligible] = useState([]);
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
    listPlacements({ limit: 100 })
      .then(({ data }) => setEligible((data || []).filter((p) => ['ACTIVE', 'COMPLETED'].includes(p.status))))
      .catch(() => setEligible([]));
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

  if (error) {
    return <ErrorState message={getErrorMessage(error)} onRetry={() => refresh()} />;
  }

  return (
    <div>
      <PageHeader
        title="Final results"
        subtitle="Aggregated final grades from evaluations and defense."
        actions={canCalculate ? <Button onClick={openCalc}>Calculate result</Button> : null}
      />

      {!isCompanySupervisor && (
        <div className="mb-4">
          <Select className="w-44" value={params.status || ''} onChange={(e) => setFilter({ status: e.target.value || undefined })}>
            <option value="">All statuses</option>
            {FINAL_RESULT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        </div>
      )}

      <Card>
        <CardBody>
          {loading ? (
            <SkeletonRow rows={6} />
          ) : data.length === 0 ? (
            <EmptyState
              title={isCompanySupervisor ? 'No results to display' : 'No final results yet'}
              description={
                isCompanySupervisor
                  ? 'Final results are a university matter and are not shown to company supervisors.'
                  : 'Calculated final results will appear here.'
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-2 py-2 font-medium">Student</th>
                    <th className="px-2 py-2 font-medium">Department</th>
                    <th className="px-2 py-2 font-medium">Company</th>
                    <th className="px-2 py-2 font-medium">Academic</th>
                    <th className="px-2 py-2 font-medium">Defense</th>
                    <th className="px-2 py-2 font-medium">Final</th>
                    <th className="px-2 py-2 font-medium">Status</th>
                    <th className="px-2 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((r) => (
                    <tr key={r.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/final-results/${r.id}`)}>
                      <td className="px-2 py-2.5 font-medium text-slate-800">
                        {r.placement?.student?.user?.firstName} {r.placement?.student?.user?.lastName}
                      </td>
                      <td className="px-2 py-2.5 text-slate-600">{r.placement?.department?.name || '—'}</td>
                      <td className="px-2 py-2.5 text-slate-600">{r.companyScore ?? '—'}</td>
                      <td className="px-2 py-2.5 text-slate-600">{r.academicScore ?? '—'}</td>
                      <td className="px-2 py-2.5 text-slate-600">{r.defenseScore ?? '—'}</td>
                      <td className="px-2 py-2.5 font-semibold text-slate-900">{r.finalScore ?? '—'}</td>
                      <td className="px-2 py-2.5"><StatusBadge status={r.status} /></td>
                      <td className="px-2 py-2.5 text-right text-xs text-indigo-600">Open</td>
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
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCalcOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={calculate} loading={busy}>Calculate</Button>
          </div>
        }
      >
        {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
        <p className="mb-3 text-sm text-slate-500">
          Uses the active grading configuration from published/reviewed evaluations and completed defenses.
        </p>
        <Select label="Placement (active or completed)" required value={placementId} onChange={(e) => setPlacementId(e.target.value)}>
          <option value="">Select placement</option>
          {eligible.map((p) => (
            <option key={p.id} value={p.id}>
              {p.student?.user?.firstName} {p.student?.user?.lastName} — {p.organization?.name || 'Org'}
            </option>
          ))}
        </Select>
      </Modal>
    </div>
  );
}