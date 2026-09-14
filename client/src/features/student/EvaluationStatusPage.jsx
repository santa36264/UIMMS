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

const TYPE_LABELS = { COMPANY: 'Company', ACADEMIC: 'Academic', DEFENSE: 'Defense' };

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

  if (loading) {
    return (
      <div>
        <PageHeader title="Evaluation status" subtitle="Company, academic and defense evaluation progress." />
        <Card><CardBody><SkeletonRow rows={6} /></CardBody></Card>
      </div>
    );
  }

  if (error) {
    return (
      <div>
        <PageHeader title="Evaluation status" subtitle="Company, academic and defense evaluation progress." />
        <ErrorState message={error} />
      </div>
    );
  }

  if (!placement) {
    return (
      <div>
        <PageHeader title="Evaluation status" subtitle="Company, academic and defense evaluation progress." />
        <EmptyState title="No placement yet" description="Your evaluation status will appear once you have an active placement." />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Evaluation status" subtitle="Company, academic and defense evaluation progress." />

      {evalsError && <ErrorState message={evalsError} />}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Evaluations" subtitle="Each evaluator's submission status" />
          <CardBody>
            {evaluations.length === 0 ? (
              <EmptyState title="No evaluations yet" description="Evaluation records appear once supervisors submit them." />
            ) : (
              <div className="space-y-3">
                {evaluations.map((e) => (
                  <div key={e.id} className="flex items-center justify-between rounded-md border border-slate-100 px-3 py-2.5">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{TYPE_LABELS[e.evaluationType] || e.evaluationType}</p>
                      <p className="text-xs text-slate-500">{e.template?.name || e.evaluationTemplate?.name || 'Evaluation'}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {e.status === 'PUBLISHED' && e.totalScore != null && (
                        <Badge tone="green">{e.totalScore}</Badge>
                      )}
                      <StatusBadge status={e.status} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Final result" subtitle="Published after all evaluations and the defense" />
          <CardBody>
            {!finalResult ? (
              <EmptyState title="Not calculated yet" description="Your final result is calculated by the coordinator once evaluations and the defense are complete." />
            ) : (
              <div className="space-y-3">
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
    <div className={`rounded-md border px-3 py-2 ${highlight ? 'border-indigo-200 bg-indigo-50' : 'border-slate-100 bg-slate-50'}`}>
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-lg font-semibold ${highlight ? 'text-indigo-700' : 'text-slate-800'}`}>{value}</p>
    </div>
  );
}