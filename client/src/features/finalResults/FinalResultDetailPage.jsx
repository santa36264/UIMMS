import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getFinalResult, getGradeConfiguration, calculateFinalResult } from './api';
import { useAuthStore } from '../../stores/authStore';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { CenterSpinner } from '../../components/ui/Spinner';
import { ErrorState } from '../../components/ui/EmptyState';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

function ScoreRow({ label, value }) {
  return (
    <div className="flex items-center justify-between rounded-md border border-slate-100 px-3 py-2">
      <span className="text-sm text-slate-600">{label}</span>
      <span className="text-sm font-semibold text-slate-900">{value ?? '—'}</span>
    </div>
  );
}

export default function FinalResultDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const canCalculate = user?.roles?.some((r) => ['COORDINATOR', 'HOD'].includes(r));

  const [result, setResult] = useState(null);
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  const load = async () => {
    try {
      const r = await getFinalResult(id);
      setResult(r);
      const c = await getGradeConfiguration().catch(() => null);
      setConfig(c);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  useEffect(() => {
    setLoading(true);
    load().finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading) return <CenterSpinner message="Loading result…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!result) return null;

  const recalc = async () => {
    setBusy(true);
    try {
      const updated = await calculateFinalResult(result.placementId);
      toastSuccess('Final result recalculated');
      setConfirm(false);
      setResult(updated);
      const c = await getGradeConfiguration().catch(() => null);
      setConfig(c);
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const student = result.placement?.student?.user;

  return (
    <div>
      <PageHeader
        backTo={() => navigate('/final-results')}
        title={student ? `${student.firstName} ${student.lastName}` : 'Final result'}
        subtitle={`${result.placement?.department?.name || ''} · ${formatDateTime(result.calculatedAt)}, last updated ${formatDateTime(result.updatedAt)}`}
        actions={<StatusBadge status={result.status} />}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Scores" />
          <CardBody>
            <div className="space-y-2">
              <ScoreRow label="Company evaluation score" value={result.companyScore} />
              <ScoreRow label="Academic evaluation score" value={result.academicScore} />
              <ScoreRow label="Defense score" value={result.defenseScore} />
              <div className="mt-2 flex items-center justify-between rounded-md border border-indigo-100 bg-indigo-50 px-3 py-2">
                <span className="text-sm font-medium text-indigo-800">Final score</span>
                <span className="text-base font-bold text-indigo-900">{result.finalScore ?? '—'}</span>
              </div>
            </div>
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Grading configuration" />
            <CardBody>
              {config ? (
                <dl className="space-y-2 text-sm">
                  {[
                    ['Company weight', config.companyWeight],
                    ['Academic weight', config.academicWeight],
                    ['Defense weight', config.defenseWeight],
                    ['Minimum pass', config.minimumPassScore],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-xs font-medium text-slate-500">{label}</dt>
                      <dd className="text-slate-800">{value ?? '—'}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-sm text-slate-500">No active grading configuration.</p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Status" />
            <CardBody>
              <dl className="space-y-2 text-sm">
                {[
                  ['Calculated', formatDateTime(result.calculatedAt)],
                  ['Grade', result.grade ?? 'Not assigned'],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs font-medium text-slate-500">{label}</dt>
                    <dd className="text-slate-800">{value ?? '—'}</dd>
                  </div>
                ))}
              </dl>
              {result.grade == null && (
                <p className="mt-2 text-xs text-slate-500">
                  Letter grades are not assigned because no grading policy is configured (documented as unresolved).
                </p>
              )}
              {canCalculate && !['APPROVED', 'PUBLISHED'].includes(result.status) && (
                <Button variant="secondary" className="mt-3 w-full" onClick={() => setConfirm(true)}>
                  Recalculate
                </Button>
              )}
              {canCalculate && ['APPROVED', 'PUBLISHED'].includes(result.status) && (
                <p className="mt-2 text-xs text-slate-500">
                  Approved/published results cannot be recalculated (post-approval correction is unresolved).
                </p>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {confirm && (
        <ConfirmDialog
          open
          onClose={() => setConfirm(false)}
          onConfirm={recalc}
          loading={busy}
          title="Recalculate final result?"
          message="Components are read from the server and the active grading configuration. The letter grade stays unassigned."
        />
      )}
    </div>
  );
}