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
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Input } from '../../components/ui/Form';
import { CenterSpinner } from '../../components/ui/Spinner';
import { ErrorState } from '../../components/ui/EmptyState';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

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
  // before they navigate away from a DRAFT evaluation.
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

  if (loading) return <CenterSpinner message="Loading evaluation…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!evaluation) return null;

  const isOwnDraft = evaluation.status === 'DRAFT' && evaluation.evaluatorUserId === user.id;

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
        await submitEvaluation(evaluation.id, {});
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
        title={`${evaluation.evaluationType} evaluation`}
        subtitle={evaluation.evaluationTemplate?.name || 'Evaluation'}
        actions={<StatusBadge status={evaluation.status} />}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Scores" />
          <CardBody>
            {criteria.length === 0 ? (
              <p className="text-sm text-slate-500">No criteria are available for this template.</p>
            ) : (
              <div className="space-y-3">
                {criteria.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-4 rounded-md border border-slate-100 px-3 py-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-slate-800">{c.name}</span>
                        {c.isRequired && <span className="text-[10px] font-semibold uppercase text-indigo-600">Required</span>}
                      </div>
                      <span className="text-xs text-slate-400">Max {c.maxScore} · weight {c.weight}</span>
                    </div>
                    {isOwnDraft ? (
                      <Input
                        type="number"
                        min={0}
                        max={c.maxScore}
                        step="0.01"
                        className="w-24"
                        value={scores[c.id] ?? ''}
                        onChange={(e) => setScores((m) => ({ ...m, [c.id]: e.target.value }))}
                      />
                    ) : (
                      <span className="w-24 text-right text-sm font-semibold text-slate-800">
                        {(evaluation.scores || []).find((s) => s.criterionId === c.id)?.score ?? '—'}
                      </span>
                    )}
                  </div>
                ))}

                <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-sm font-medium text-slate-600">Total</span>
                  <span className="text-base font-semibold text-slate-900">
                    {evaluation.totalScore ?? '—'}
                    {evaluation.evaluationTemplate?.totalPoints ? ` / ${evaluation.evaluationTemplate.totalPoints}` : ''}
                  </span>
                </div>
              </div>
            )}
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Details" />
            <CardBody>
              <dl className="space-y-2 text-sm">
                {[
                  ['Type', evaluation.evaluationType],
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
            <CardBody className="space-y-2">
              {evaluation.comments && (
                <div className="rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-700">
                  {evaluation.comments}
                </div>
              )}
              {isOwnDraft && (
                <div className="space-y-2">
                  <Button className="w-full" loading={saving} onClick={saveScores}>Save scores</Button>
                  <Button variant="secondary" className="w-full" onClick={() => setConfirm('submit')}>Submit for review</Button>
                </div>
              )}
              {isCoordinator && evaluation.status === 'SUBMITTED' && (
                <Button className="w-full" onClick={() => setConfirm('review')}>Mark reviewed</Button>
              )}
              {isCoordinator && evaluation.status === 'REVIEWED' && (
                <Button className="w-full" onClick={() => setConfirm('publish')}>Publish</Button>
              )}
              {!isOwnDraft && !isCoordinator && (
                <p className="text-sm text-slate-500">Viewing submitted evaluation.</p>
              )}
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
        />
      )}

      {/* Unsaved-changes guard */}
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