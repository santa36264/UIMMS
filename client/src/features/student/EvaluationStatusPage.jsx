import { useEffect, useState } from 'react';
import useStudentPlacement from './useStudentPlacement';
import { listEvaluations } from '../evaluations/api';
import { getFinalResultByPlacement } from '../finalResults/api';
import PageHeader from '../../components/ui/PageHeader';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import StatusBadge from '../../components/ui/StatusBadge';
import { EmptyState, ErrorState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import { getErrorMessage } from '../../services/api';
import { humanizeStatus } from '../../constants';

/**
 * Evaluation status (Master Fixation §15). Students view their own evaluations
 * and, once published, their final result breakdown. No grades are invented or
 * precomputed client-side — only published server data is shown.
 */
export default function EvaluationStatusPage() {
  const { placement, loading, error } = useStudentPlacement();
  const [evaluations, setEvaluations] = useState([]);
  const [finalResult, setFinalResult] = useState(null);
  const [evalsError, setEvalsError] = useState('');

  useEffect(() => {
    if (!placement) {
      setEvaluations([]);
      setFinalResult(null);
      return;
    }
    let cancelled = false;
    setEvalsError('');
    listEvaluations({ placementId: placement.id, limit: 50 })
      .then((body) => { if (!cancelled) setEvaluations(body.data || []); })
      .catch((err) => { if (!cancelled) setEvalsError(getErrorMessage(err)); });

    getFinalResultByPlacement(placement.id)
      .then((data) => { if (!cancelled) setFinalResult(data); })
      .catch(() => { if (!cancelled) setFinalResult(null); });

    return () => { cancelled = true; };
  }, [placement]);

  const header = (
    <PageHeader title="Evaluation status" subtitle="Your evaluation progress and published final result." />
  );

  if (loading) {
    return (
      <div>
        {header}
        <Card><CardBody><SkeletonRow rows={6} /></CardBody></Card>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        {header}
        <ErrorState message={error} />
      </div>
    );
  }

  if (!placement) {
    return (
      <div>
        {header}
        <EmptyState title="No placement yet" description="Your evaluation status will appear once you have an active placement." />
      </div>
    );
  }

  return (
    <div>
      {header}

      {evalsError && <div className="mb-4"><ErrorState message={evalsError} /></div>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Evaluations" subtitle="Each evaluator's submission status" />
          <CardBody className="p-0 sm:p-0">
            {evaluations.length === 0 ? (
              <div className="p-5">
                <EmptyState title="No evaluations yet" description="Evaluation records appear once supervisors submit them." />
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {evaluations.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-800">{humanizeStatus(e.evaluationType)}</p>
                      <p className="text-xs text-slate-500">{e.template?.name || e.evaluationTemplate?.name || 'Evaluation'}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {e.status === 'PUBLISHED' && e.totalScore != null && (
                        <Badge tone="green">{e.totalScore}</Badge>
                      )}
                      <StatusBadge status={e.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Final result" subtitle="Published after evaluations and the defense are complete." />
          <CardBody className="p-0 sm:p-0">
            {!finalResult ? (
              <div className="p-5">
                <EmptyState
                  title="Not calculated yet"
                  description="Your final result is calculated by the coordinator once evaluations and the defense are complete."
                />
              </div>
            ) : (
              <div className="space-y-3 px-5 py-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate-500">Status</span>
                  <StatusBadge status={finalResult.status} />
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <ScoreBox label="Company" value={finalResult.companyScore ?? '—'} />
                  <ScoreBox label="Academic" value={finalResult.academicScore ?? '—'} />
                  <ScoreBox label="Defense" value={finalResult.defenseScore ?? '—'} />
                  <ScoreBox label="Final" value={finalResult.finalScore ?? '—'} highlight />
                </div>
                {finalResult.grade && (
                  <p className="text-sm text-slate-500">Final grade: <span className="font-semibold text-slate-800">{finalResult.grade}</span></p>
                )}
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function ScoreBox({ label, value, highlight }) {
  return (
    <div className={`rounded-md border px-3 py-2 ${highlight ? 'border-brand-200 bg-brand-50' : 'border-slate-100 bg-slate-50'}`}>
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-lg font-semibold tabular-nums ${highlight ? 'text-brand-700' : 'text-slate-800'}`}>{value}</p>
    </div>
  );
}
