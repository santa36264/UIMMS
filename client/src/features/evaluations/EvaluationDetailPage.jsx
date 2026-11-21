import { useEffect, useRef, useState } from 'react';
import { useBlocker, useNavigate, useParams } from 'react-router-dom';
import {
  getEvaluation,
  getTemplate,
  updateEvaluation,
  submitEvaluation,
  reviewEvaluation,
  publishEvaluation,
} from './api';
import { useAuthStore } from '../../stores/authStore';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Input } from '../../components/ui/Form';
import { CenterSpinner } from '../../components/ui/Spinner';
import { EmptyState, ErrorState } from '../../components/ui/EmptyState';
import ProgressBar from '../../components/ui/ProgressBar';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';
import { humanizeStatus } from '../../constants';

const STATUS_HELP = {
  DRAFT: 'Editable by its evaluator while scores are being entered.',
  SUBMITTED: 'Awaiting coordinator review.',
  REVIEWED: 'Reviewed and ready to publish.',
  PUBLISHED: 'Published and visible to the student.',
};

export default function EvaluationDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const isCoordinator = user?.roles?.includes('COORDINATOR');

  const [evaluation, setEvaluation] = useState(null);
  const [criteria, setCriteria] = useState([]);
  const [scores, setScores] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirm, setConfirm] = useState(''); // submit | review | publish

  // Track whether the user has edited scores without saving so we can warn
  // before navigating away from a DRAFT evaluation.
  const savedScoresRef = useRef({});
  const isDirty =
    evaluation?.status === 'DRAFT' &&
    evaluation?.evaluatorUserId === user?.id &&
    Object.entries(scores).some(
      ([k, v]) => String(v) !== String(savedScoresRef.current[k] ?? '')
    );
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isDirty && currentLocation.pathname !== nextLocation.pathname
  );

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const e = await getEvaluation(id);
      setEvaluation(e);
      const t = await getTemplate(e.evaluationTemplateId).catch(() => null);
      const crit = t?.criteria || [];
      setCriteria(crit);
      const map = {};
      for (const c of crit) {
        const existing = (e.scores || []).find((s) => s.criterionId === c.id);
        map[c.id] = existing ? String(existing.score) : '';
      }
      setScores(map);
      savedScoresRef.current = { ...map };
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading) {
    return (
      <div>
        <PageHeader backTo={() => navigate('/evaluations')} title="Evaluation" subtitle="Loading evaluation details…" />
        <CenterSpinner message="Loading evaluation…" />
      </div>
    );
  }
  if (error) {
    return (
      <div>
        <PageHeader backTo={() => navigate('/evaluations')} title="Evaluation" subtitle="This evaluation could not be loaded." />
        <ErrorState message={error} onRetry={load} />
      </div>
    );
  }
  if (!evaluation) {
    return (
      <div>
        <PageHeader backTo={() => navigate('/evaluations')} title="Evaluation" />
        <EmptyState title="Evaluation not found" description="This evaluation is no longer available." />
      </div>
    );
  }

  const isOwnDraft = evaluation.status === 'DRAFT' && evaluation.evaluatorUserId === user.id;
  const maxPoints = evaluation.evaluationTemplate?.totalPoints;

  const saveScores = async () => {
    setSaving(true);
    try {
      const payload = {
        scores: Object.entries(scores)
          .filter(([, value]) => value !== '' && value !== null && value !== undefined)
          .map(([criterionId, value]) => ({
            criterionId,
            score: Number(value),
          })),
      };
      await updateEvaluation(evaluation.id, payload);
      savedScoresRef.current = { ...scores };
      toastSuccess('Scores saved');
      await load();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const runAction = async () => {
    setSubmitting(true);
    try {
      if (confirm === 'submit') {
        await submitEvaluation(evaluation.id);
        toastSuccess('Evaluation submitted');
      } else if (confirm === 'review') {
        await reviewEvaluation(evaluation.id);
        toastSuccess('Evaluation marked reviewed');
      } else if (confirm === 'publish') {
        await publishEvaluation(evaluation.id);
        toastSuccess('Evaluation published');
      }
      setConfirm('');
      await load();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <PageHeader
        backTo={() => navigate('/evaluations')}
        title={`${humanizeStatus(evaluation.evaluationType)} evaluation`}
        subtitle={evaluation.evaluationTemplate?.name || 'Evaluation'}
        actions={<StatusBadge status={evaluation.status} />}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Criteria and scores"
            subtitle={isOwnDraft
              ? 'Enter scores for the criteria below, then save or submit.'
              : 'Scores are read-only outside your own draft.'}
            action={isDirty ? <Badge tone="amber">Unsaved changes</Badge> : null}
          />
          <CardBody>
            {criteria.length === 0 ? (
              <EmptyState
                title="No criteria available"
                description="This evaluation template has no criteria to score."
              />
            ) : (
              <div className="space-y-3">
                <ul className="space-y-2">
                  {criteria.map((c) => {
                    const savedScore = (evaluation.scores || []).find((s) => s.criterionId === c.id)?.score;
                    return (
                      <li key={c.id} className="flex flex-col gap-2 rounded-lg border border-slate-100 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-slate-800">{c.name}</span>
                            {c.isRequired && <Badge tone="blue" size="sm">Required</Badge>}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Max {c.maxScore} · weight {c.weight}
                          </p>
                        </div>
                        {isOwnDraft ? (
                          <Input
                            type="number"
                            min={0}
                            max={c.maxScore}
                            step="0.01"
                            className="w-full sm:w-24"
                            aria-label={`Score for ${c.name}`}
                            value={scores[c.id] ?? ''}
                            onChange={(e) => setScores((m) => ({ ...m, [c.id]: e.target.value }))}
                          />
                        ) : (
                          <span className="text-sm font-semibold tabular-nums text-slate-800 sm:w-24 sm:text-right">
                            {savedScore ?? '—'}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>

                <div className="rounded-lg bg-slate-50 px-3 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-medium text-slate-600">Total score</span>
                    <span className="text-base font-semibold tabular-nums text-slate-900">
                      {evaluation.totalScore ?? '—'}
                      {maxPoints ? <span className="text-sm font-normal text-slate-500"> / {maxPoints}</span> : null}
                    </span>
                  </div>
                  {maxPoints ? (
                    <ProgressBar
                      className="mt-2"
                      value={evaluation.totalScore ?? 0}
                      max={maxPoints}
                      label={`Total score: ${evaluation.totalScore ?? 0} of ${maxPoints}`}
                      showLabel={false}
                    />
                  ) : null}
                </div>
              </div>
            )}
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Details" subtitle={STATUS_HELP[evaluation.status] || 'Evaluation details.'} />
            <CardBody>
              <dl className="space-y-2 text-sm">
                {[
                  ['Type', humanizeStatus(evaluation.evaluationType)],
                  ['Template', evaluation.evaluationTemplate?.name],
                  ['Created', formatDateTime(evaluation.createdAt)],
                  ['Submitted', evaluation.submittedAt ? formatDateTime(evaluation.submittedAt) : '—'],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs font-medium text-slate-500">{label}</dt>
                    <dd className="text-slate-800">{value || '—'}</dd>
                  </div>
                ))}
              </dl>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Comments" />
            <CardBody className="space-y-3">
              {evaluation.comments ? (
                <div className="rounded-md bg-slate-50 px-3 py-2 text-sm leading-relaxed text-slate-700">
                  {evaluation.comments}
                </div>
              ) : (
                <p className="text-sm text-slate-500">No comments were recorded.</p>
              )}

              <div className="border-t border-slate-100 pt-3">
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Workflow actions</p>
                <div className="space-y-2">
                  {isOwnDraft && (
                    <>
                      <Button variant="brand" className="w-full" loading={saving} onClick={saveScores}>
                        Save scores
                      </Button>
                      <Button variant="secondary" className="w-full" onClick={() => setConfirm('submit')}>
                        Submit for review
                      </Button>
                      {isDirty && (
                        <p className="text-xs text-amber-700" role="status">You have unsaved score changes.</p>
                      )}
                    </>
                  )}
                  {isCoordinator && evaluation.status === 'SUBMITTED' && (
                    <Button variant="brand" className="w-full" onClick={() => setConfirm('review')}>
                      Mark reviewed
                    </Button>
                  )}
                  {isCoordinator && evaluation.status === 'REVIEWED' && (
                    <Button variant="brand" className="w-full" onClick={() => setConfirm('publish')}>
                      Publish evaluation
                    </Button>
                  )}
                  {!isOwnDraft && !isCoordinator && (
                    <p className="text-sm text-slate-500">No actions are available at this stage.</p>
                  )}
                </div>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>

      {confirm && (
        <ConfirmDialog
          open
          onClose={() => setConfirm('')}
          onConfirm={runAction}
          loading={submitting}
          title={
            confirm === 'submit' ? 'Submit evaluation?' :
            confirm === 'review' ? 'Mark as reviewed?' : 'Publish evaluation?'
          }
          message={
            confirm === 'submit'
              ? 'All required criteria must be scored. This cannot be undone through the UI.'
              : confirm === 'review'
                ? 'The submitted evaluation will be marked as reviewed.'
                : 'Students will be able to see the published evaluation.'
          }
          confirmLabel={
            confirm === 'submit' ? 'Submit evaluation' :
            confirm === 'review' ? 'Mark reviewed' : 'Publish'
          }
        />
      )}

      {blocker.state === 'blocked' && (
        <ConfirmDialog
          open
          title="Leave with unsaved scores?"
          message="You have changed scores that haven't been saved yet. If you leave now your changes will be lost."
          confirmLabel="Leave anyway"
          cancelLabel="Stay"
          onConfirm={() => blocker.proceed()}
          onClose={() => blocker.reset()}
        />
      )}
    </div>
  );
}
