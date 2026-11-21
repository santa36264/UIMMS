import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getFinalResult, getGradeConfiguration, calculateFinalResult } from './api';
import { useAuthStore } from '../../stores/authStore';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { CenterSpinner } from '../../components/ui/Spinner';
import { EmptyState, ErrorState } from '../../components/ui/EmptyState';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

const STATUS_HELP = {
  DRAFT: 'Draft — no final grade has been calculated yet.',
  CALCULATED: 'Calculated from the current component scores and active configuration.',
  APPROVED: 'Approved — recalculation is locked to protect the approved result.',
  PUBLISHED: 'Published — recalculation is locked to protect the published result.',
};

function ScoreRow({ label, value, highlight = false }) {
  return (
    <div className={`flex items-center justify-between rounded-md border px-3 py-2 ${
      highlight ? 'border-brand-100 bg-brand-50' : 'border-slate-100 bg-white'
    }`}>
      <span className={`text-sm ${highlight ? 'font-medium text-brand-800' : 'text-slate-600'}`}>{label}</span>
      <span className={`font-semibold tabular-nums ${highlight ? 'text-base text-brand-900' : 'text-sm text-slate-900'}`}>
        {value ?? '—'}
      </span>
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
    setError('');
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

  const pageHeader = (
    <PageHeader
      backTo={() => navigate('/final-results')}
      title={result?.placement?.student?.user
        ? `${result.placement.student.user.firstName} ${result.placement.student.user.lastName}`
        : 'Final result'}
      subtitle={loading
        ? 'Loading result…'
        : result
          ? `${result.placement?.department?.name || ''} · calculated ${formatDateTime(result.calculatedAt)}`
          : 'Final result details'}
      actions={result ? <StatusBadge status={result.status} /> : null}
    />
  );

  if (loading) {
    return (
      <div>
        {pageHeader}
        <CenterSpinner message="Loading result…" />
      </div>
    );
  }
  if (error) {
    return (
      <div>
        {pageHeader}
        <ErrorState message={error} onRetry={load} />
      </div>
    );
  }
  if (!result) {
    return (
      <div>
        {pageHeader}
        <EmptyState title="Result not found" description="This final result is no longer available." />
      </div>
    );
  }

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

  return (
    <div>
      {pageHeader}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Scores"
            subtitle="Component scores are calculated from server-side evaluation and defense data."
          />
          <CardBody>
            <div className="space-y-2">
              <ScoreRow label="Company evaluation score" value={result.companyScore} />
              <ScoreRow label="Academic evaluation score" value={result.academicScore} />
              <ScoreRow label="Defense score" value={result.defenseScore} />
              <div className="pt-2">
                <ScoreRow label="Final score" value={result.finalScore} highlight />
              </div>
            </div>
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Grading configuration" subtitle="Weights applied when this result was loaded." />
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
                      <dd className="tabular-nums text-slate-800">{value ?? '—'}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-sm text-slate-500">No active grading configuration.</p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Status" subtitle={STATUS_HELP[result.status] || 'Final result status.'} />
            <CardBody className="space-y-3">
              <dl className="space-y-2 text-sm">
                {[
                  ['Calculated', formatDateTime(result.calculatedAt)],
                  ['Last updated', formatDateTime(result.updatedAt)],
                  ['Grade', result.grade ?? 'Not assigned'],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs font-medium text-slate-500">{label}</dt>
                    <dd className="text-slate-800">{value || '—'}</dd>
                  </div>
                ))}
              </dl>

              {result.grade == null ? (
                <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
                  Letter grades are not assigned because no grading policy is configured (documented as unresolved).
                </p>
              ) : (
                <Badge tone="green">Grade {result.grade}</Badge>
              )}

              {canCalculate && !['APPROVED', 'PUBLISHED'].includes(result.status) && (
                <Button variant="secondary" className="w-full" onClick={() => setConfirm(true)}>
                  Recalculate
                </Button>
              )}
              {canCalculate && ['APPROVED', 'PUBLISHED'].includes(result.status) && (
                <p className="text-xs leading-relaxed text-slate-500">
                  Approved/published results cannot be recalculated (post-approval correction is unresolved).
                </p>
              )}
              {!canCalculate && (
                <p className="text-xs text-slate-500">Only coordinators and HODs can recalculate this result.</p>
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
          confirmLabel="Recalculate"
        />
      )}
    </div>
  );
}
