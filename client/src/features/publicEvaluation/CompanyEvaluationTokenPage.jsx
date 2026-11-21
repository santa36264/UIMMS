import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getPublicEvaluation, submitPublicEvaluation } from './api';
import PageHeader from '../../components/ui/PageHeader';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import { Input, Textarea } from '../../components/ui/Form';
import { CenterSpinner } from '../../components/ui/Spinner';
import { EmptyState, ErrorState } from '../../components/ui/EmptyState';
import { getErrorMessage } from '../../services/api';

/**
 * Public company evaluation page (Master Fixation D).
 * No login required — the backend validates the single-use, time-limited token
 * (stored as a SHA-256 hash only). Renders the active COMPANY template and
 * submits scores; client-side checks reflect server rules (required criteria,
 * 0..maxScore ranges) but the server remains authoritative.
 */
export default function CompanyEvaluationTokenPage() {
  const { token } = useParams();

  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [scores, setScores] = useState({});
  const [comments, setComments] = useState({});
  const [overallComments, setOverallComments] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError('');
    getPublicEvaluation(token)
      .then((data) => {
        if (cancelled) return;
        setForm(data);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(getErrorMessage(err));
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, [token]);

  const criteria = useMemo(() => form?.template?.criteria || [], [form]);
  const requiredIds = useMemo(() => criteria.filter((c) => c.isRequired).map((c) => c.id), [criteria]);

  const setScore = (id, value) => setScores((prev) => ({ ...prev, [id]: value }));
  const setCriterionComment = (id, value) => setComments((prev) => ({ ...prev, [id]: value }));

  const validate = () => {
    for (const id of requiredIds) {
      const raw = scores[id];
      if (raw === '' || raw === undefined || raw === null) {
        return `"${criteria.find((c) => c.id === id)?.name}" is required.`;
      }
    }
    for (const c of criteria) {
      const raw = scores[c.id];
      if (raw !== '' && raw !== undefined && raw !== null) {
        const num = Number(raw);
        if (Number.isNaN(num) || num < 0 || num > c.maxScore) {
          return `"${c.name}" must be between 0 and ${c.maxScore}.`;
        }
      }
    }
    return '';
  };

  const submit = async () => {
    const err = validate();
    if (err) {
      setFormError(err);
      return;
    }
    setBusy(true);
    setFormError('');
    try {
      const payload = {
        evaluationTemplateId: form.template.id,
        comments: overallComments.trim() || undefined,
        scores: criteria.map((c) => ({
          criterionId: c.id,
          score: Number(scores[c.id] ?? 0),
          comment: comments[c.id]?.trim() || undefined,
        })),
      };
      await submitPublicEvaluation(token, payload);
      setSubmitted(true);
    } catch (error) {
      setFormError(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <CenterSpinner message="Loading evaluation form…" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md">
          <PageHeader title="Company evaluation" subtitle="This evaluation link cannot be opened." />
          <ErrorState message={loadError} />
          <p className="mt-2 text-center text-xs text-slate-500">
            The link may be invalid, expired, or already used. Contact your coordinator if you believe it is still valid.
          </p>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <Card className="w-full max-w-md">
          <CardHeader title="Evaluation submitted" />
          <CardBody className="text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </span>
            <h2 className="mt-3 text-lg font-semibold text-slate-900">Thank you</h2>
            <p className="mt-1 text-sm text-slate-600">
              Your evaluation for {form?.organization?.name} has been submitted. This link is now used and cannot be reused.
            </p>
          </CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 py-8">
      <div className="mx-auto max-w-2xl px-4">
        <PageHeader
          title={`Company evaluation — ${form?.organization?.name || '…'}`}
          subtitle={form?.template?.description || 'Please rate the intern on each criterion.'}
        />

        <Card>
          <CardHeader
            title={form?.template?.name || 'Evaluation form'}
            subtitle={`Out of ${form?.template?.totalPoints} points total`}
            action={<Badge tone="blue">Confidential link</Badge>}
          />
          <CardBody className="space-y-5">
            {formError && (
              <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                {formError}
              </p>
            )}

            {criteria.length === 0 ? (
              <EmptyState
                title="No criteria configured"
                description="This evaluation template has no criteria to score yet."
              />
            ) : (
              <ul className="space-y-3">
                {criteria.map((c) => (
                  <li key={c.id} className="rounded-lg border border-slate-100 p-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="text-sm font-medium text-slate-800">
                        {c.name}
                        {c.isRequired && <span className="ml-1 text-red-500" aria-hidden="true">*</span>}
                        {c.isRequired && <span className="sr-only">(required)</span>}
                      </p>
                      <span className="text-xs text-slate-500">0 – {c.maxScore}</span>
                    </div>
                    {c.description && <p className="mt-0.5 text-xs text-slate-500">{c.description}</p>}
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <Input
                        type="number"
                        step="any"
                        min={0}
                        max={c.maxScore}
                        label="Score"
                        value={scores[c.id] ?? ''}
                        onChange={(e) => setScore(c.id, e.target.value)}
                        aria-label={`Score for ${c.name}`}
                      />
                      <Input
                        type="text"
                        label="Comment (optional)"
                        value={comments[c.id] ?? ''}
                        onChange={(e) => setCriterionComment(c.id, e.target.value)}
                        aria-label={`Comment for ${c.name}`}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <Textarea
              label="Overall comments"
              rows={3}
              value={overallComments}
              onChange={(e) => setOverallComments(e.target.value)}
              placeholder="Optional overall impression."
            />

            <div className="flex justify-end">
              <Button variant="brand" onClick={submit} loading={busy} disabled={criteria.length === 0}>
                Submit evaluation
              </Button>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
