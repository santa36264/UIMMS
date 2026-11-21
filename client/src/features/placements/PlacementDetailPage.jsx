import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  getPlacement,
  getPlacementStatusHistory,
  transitionPlacementStatus,
} from './api';
import {
  generateSupportLetter,
  getSupportLetter,
  getSupportLetterDownloadUrl,
} from '../supportLetters/api';
import {
  getAcceptanceStatus,
  submitAcceptance,
  resubmitAcceptance,
  reviewAcceptance,
  rejectAcceptance,
  verifyAcceptance,
  activatePlacement,
} from '../acceptance/api';
import {
  getInternshipProgress,
} from '../internshipProgress/api';
import {
  getFinalResultByPlacement,
  calculateFinalResult,
} from '../finalResults/api';
import { getMySupervisor } from '../supervisorAssignments/api';
import { downloadDocumentFile } from '../documents/api';
import { useAuthStore } from '../../stores/authStore';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import Tabs from '../../components/ui/Tabs';
import Timeline from '../../components/ui/Timeline';
import Stepper from '../../components/ui/Stepper';
import StatusBadge from '../../components/ui/StatusBadge';
import Badge from '../../components/ui/Badge';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Modal from '../../components/ui/Modal';
import { Textarea, Select } from '../../components/ui/Form';
import ProgressBar from '../../components/ui/ProgressBar';
import { FileUpload } from '../../components/ui/FileUpload';
import OrgNameCell, { PersonName } from '../../components/domain/OrgNameCell';
import { CenterSpinner } from '../../components/ui/Spinner';
import { ErrorState } from '../../components/ui/EmptyState';
import { formatDate, formatDateTime, fullName, formatBytes } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';
import { downloadAuthenticatedFile } from '../../utils/download';
import { PLACEMENT_TRANSITIONS } from '../../constants';

export default function PlacementDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const roles = user?.roles || [];
  const isManager = roles.some((r) => ['COORDINATOR', 'HOD'].includes(r));
  const isCoordinator = roles.includes('COORDINATOR');
  const isStudent = roles.includes('STUDENT');

  const [placement, setPlacement] = useState(null);
  const [history, setHistory] = useState([]);
  const [acceptance, setAcceptance] = useState(null);
  const [letter, setLetter] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('overview');

  const loadBase = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [p, h, a] = await Promise.all([
        getPlacement(id),
        getPlacementStatusHistory(id).catch(() => []),
        getAcceptanceStatus(id).catch(() => null),
      ]);
      setPlacement(p);
      setHistory(h || []);
      setAcceptance(a);
      // letter metadata — placement-scoped, may 404 when none exists
      getSupportLetter(id)
        .then(setLetter)
        .catch(() => setLetter(null));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadBase();
  }, [loadBase]);

  const tabs = useMemo(() => {
    const list = [
      { key: 'overview', label: 'Overview' },
      { key: 'timeline', label: 'Status history' },
      { key: 'letter', label: 'Support letter' },
      { key: 'acceptance', label: 'Acceptance' },
      { key: 'progress', label: 'Progress' },
    ];
    if (isStudent) list.push({ key: 'supervisor', label: 'My supervisor' });
    if (isStudent || isManager) list.push({ key: 'result', label: 'Final result' });
    return list;
  }, [isStudent, isManager]);

  if (loading) return <CenterSpinner message="Loading placement…" />;
  if (error) return <ErrorState message={error} onRetry={loadBase} />;
  if (!placement) return null;

  const subtitleParts = [
    `Ref ${placement.id.slice(0, 8)}…`,
    `Started ${formatDate(placement.startDate)}`,
    placement.organization?.name,
  ].filter(Boolean);

  return (
    <div className="space-y-4">
      <PageHeader
        backTo={() => navigate('/placements')}
        title={<span className="flex items-center gap-2">Placement <StatusBadge status={placement.status} /></span>}
        subtitle={subtitleParts.join(' · ')}
      />

      <Tabs tabs={tabs} active={tab} onChange={setTab} ariaLabel="Placement sections" />

      {tab === 'overview' && (
        <OverviewTab placement={placement} acceptance={acceptance} letter={letter} />
      )}
      {tab === 'timeline' && (
        <TimelineTab placement={placement} history={history} onUpdated={loadBase} isManager={isManager} />
      )}
      {tab === 'letter' && (
        <LetterTab placement={placement} letter={letter} isManager={isManager} onUpdated={loadBase} />
      )}
      {tab === 'acceptance' && (
        <AcceptanceTab placement={placement} acceptance={acceptance} isManager={isManager} isCoordinator={isCoordinator} user={user} onUpdated={loadBase} />
      )}
      {tab === 'progress' && <ProgressTab placementId={placement.id} />}
      {tab === 'supervisor' && <SupervisorTab placementId={placement.id} onUpdated={loadBase} />}
      {tab === 'result' && <ResultTab placementId={placement.id} isManager={isManager} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */

function OverviewTab({ placement, acceptance, letter }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader title="Placement details" subtitle="Key facts recorded for this placement." />
        <CardBody>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Field label="Organization">
              {placement.organization?.name || placement.organizationId}
            </Field>
            <Field label="Placement source">{placement.placementSource || '—'}</Field>
            <Field label="Start date">{formatDate(placement.startDate)}</Field>
            <Field label="Expected end date">{formatDate(placement.expectedEndDate)}</Field>
            <Field label="Actual end date">{formatDate(placement.actualEndDate)}</Field>
            <Field label="Department">
              {placement.department?.name
                ? `${placement.department.name}${placement.department.code ? ` (${placement.department.code})` : ''}`
                : '—'}
            </Field>
            <Field label="Academic year">
              {placement.academicYear?.name || '—'}
            </Field>
            <Field label="Approved at">{formatDateTime(placement.approvedAt)}</Field>
            <Field label="Completed at">{formatDateTime(placement.completedAt)}</Field>
          </dl>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Documentation status" subtitle="Letters and acceptance currently on file." />
        <CardBody className="space-y-3">
          <div className="flex items-center justify-between rounded-md border border-slate-100 px-3 py-2">
            <span className="text-sm text-slate-600">Support letter</span>
            {letter ? (
              <Badge tone="green">Generated</Badge>
            ) : (
              <Badge tone="amber">Not generated</Badge>
            )}
          </div>
          <div className="flex items-center justify-between rounded-md border border-slate-100 px-3 py-2">
            <span className="text-sm text-slate-600">Acceptance</span>
            <StatusBadge status={acceptance?.acceptanceStatus || 'NOT_SUBMITTED'} />
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="text-sm text-slate-800">{children}</dd>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Status history                                                      */
/* ------------------------------------------------------------------ */

function TimelineTab({ placement, history, onUpdated, isManager }) {
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState('');
  const [reason, setReason] = useState('');
  const [reasonFor, setReasonFor] = useState(null);

  const allowed = PLACEMENT_TRANSITIONS[placement.status] || [];

  const runTransition = async (toStatus) => {
    setBusy(toStatus);
    try {
      await transitionPlacementStatus(placement.id, toStatus, reason || undefined);
      toastSuccess(`Placement moved to ${toStatus}`);
      setConfirm(null);
      setReasonFor(null);
      setReason('');
      await onUpdated();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const timeline = history.map((h) => ({
    title: `${h.fromStatus} → ${h.toStatus}`,
    meta: `${formatDateTime(h.changedAt)}${h.reason ? ` · ${h.reason}` : ''}${
      h.changedBy ? ` · by ${fullName(h.changedBy)}` : ''
    }`,
    active: h.toStatus === placement.status,
    status: h.toStatus,
  }));

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader title="Status history" subtitle="Every status change recorded for this placement." />
        <CardBody>
          <Timeline items={timeline} />
        </CardBody>
      </Card>

      {isManager && allowed.length > 0 && (
        <Card className="h-fit">
          <CardHeader title="Advance placement" subtitle="Server-enforced transitions only." />
          <CardBody className="flex flex-col gap-2">
            {allowed.map((toStatus) => (
              <Button
                key={toStatus}
                variant={toStatus === 'REJECTED' || toStatus === 'CANCELLED' ? 'danger' : 'secondary'}
                onClick={() => {
                  if (toStatus === 'REJECTED' || toStatus === 'CANCELLED') {
                    setReasonFor(toStatus);
                  } else {
                    setConfirm(toStatus);
                  }
                }}
              >
                {toStatus}
              </Button>
            ))}
            <p className="mt-1 text-[11px] text-slate-400">
              Non-terminal transitions are recorded with an optional reason.
            </p>
          </CardBody>
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={() => runTransition(confirm)}
        title={`Move placement to ${confirm}?`}
        message="Confirm this status change."
        loading={busy === confirm}
      />

      <Modal
        open={Boolean(reasonFor)}
        onClose={() => setReasonFor(null)}
        title={`Move placement to ${reasonFor}?`}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setReasonFor(null)} disabled={!!busy}>Cancel</Button>
            <Button
              variant="danger"
              loading={busy === reasonFor}
              onClick={() => runTransition(reasonFor)}
            >
              Confirm
            </Button>
          </div>
        }
      >
        <Textarea
          label="Reason (optional)"
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Support letter                                                      */
/* ------------------------------------------------------------------ */

function LetterTab({ placement, letter, isManager, onUpdated }) {
  const [busy, setBusy] = useState(false);

  const generate = async () => {
    setBusy(true);
    try {
      const created = await generateSupportLetter(placement.id);
      toastSuccess(`Support letter generated: ${created.letterNumber}`);
      await onUpdated();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    try {
      await downloadAuthenticatedFile(
        getSupportLetterDownloadUrl(placement.id),
        'support-letter.pdf'
      );
    } catch (err) {
      toastError(getErrorMessage(err));
    }
  };

  const LETTER_ALLOWED = ['APPROVED', 'LETTER_GENERATED', 'COMPANY_ACCEPTED', 'ACTIVE', 'COMPLETED'];
  const canGenerate = isManager && LETTER_ALLOWED.includes(placement.status) && !letter;

  return (
    <div className="grid max-w-2xl gap-4">
      <Card>
        <CardHeader
          title="Support letter"
          subtitle="Official letter issued to the host organization on behalf of the university."
        />
        <CardBody>
          {letter ? (
            <dl className="grid gap-3 sm:grid-cols-2">
              <Field label="Letter number">{letter.letterNumber}</Field>
              <Field label="Issue date">{formatDate(letter.issueDate)}</Field>
              <Field label="Generated at">{formatDateTime(letter.generatedAt)}</Field>
              <Field label="Generated by">{fullName(letter.generatedBy)}</Field>
              <Field label="Status">
                <StatusBadge status={letter.status} />
              </Field>
              <Field label="Verification code">
                {letter.qrToken ? (
                  <span className="break-all font-mono text-xs">{letter.qrToken}</span>
                ) : (
                  '—'
                )}
              </Field>
            </dl>
          ) : (
            <p className="text-sm text-slate-500">
              No support letter exists for this placement yet.
              {canGenerate
                ? ' Click "Generate support letter" below to issue one.'
                : ' A support letter can be generated once the placement is approved.'}
            </p>
          )}
        </CardBody>
      </Card>

      <div className="flex gap-2">
        {canGenerate && (
          <Button onClick={generate} loading={busy}>
            Generate support letter
          </Button>
        )}
        {letter && (
          <Button variant="secondary" onClick={download}>
            Download PDF
          </Button>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Acceptance                                                          */
/* ------------------------------------------------------------------ */

const STEP_LABELS = ['Upload', 'Confirm'];

function AcceptanceTab({ placement, acceptance, isManager, isCoordinator, user, onUpdated }) {
  const [file, setFile] = useState(null);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  if (!acceptance) {
    return <ErrorState message="Acceptance status is unavailable." />;
  }

  const status = acceptance.acceptanceStatus; // NOT_SUBMITTED | SUBMITTED | UNDER_REVIEW | ACCEPTED | REJECTED
  const placementStatus = acceptance.placementStatus;
  const canSubmit = isManager ? false : acceptance.canSubmit;
  const canResubmit = isManager ? false : acceptance.canResubmit;
  // Acceptance review/verify requires the placement to be awaiting acceptance.
  const canManageAcceptance = placementStatus === 'LETTER_GENERATED';

  const doSubmit = async (resubmit) => {
    if (!file) return;
    setBusy(true);
    try {
      if (resubmit) {
        await resubmitAcceptance(placement.id, file);
      } else {
        await submitAcceptance(placement.id, file);
      }
      toastSuccess('Acceptance document submitted');
      setStep(0);
      setFile(null);
      await onUpdated();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const downloadSubmitted = async () => {
    setBusy('download');
    try {
      await downloadDocumentFile(acceptance.document.id, acceptance.document.fileName);
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  const coordinatorAction = async (label, fn, successMsg) => {
    setBusy(label);
    try {
      await fn(placement.id);
      toastSuccess(successMsg);
      setRejectOpen(false);
      await onUpdated();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="grid max-w-3xl gap-4">
      <Card>
        <CardHeader title="Acceptance letter" subtitle="Host organization acceptance of the placement." />
        <CardBody>
          <div className="flex items-center gap-2">
            <span className="text-sm text-slate-600">Acceptance</span>
            <Badge tone={status === 'ACCEPTED' ? 'green' : status === 'REJECTED' ? 'red' : 'amber'}>
              {status}
            </Badge>
            <span className="text-xs text-slate-400">placement: {placementStatus}</span>
          </div>
          {acceptance.rejectionReason && (
            <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              Rejected: {acceptance.rejectionReason}
            </p>
          )}
        </CardBody>
      </Card>

      {!isManager && (canSubmit || canResubmit) && (
        <Card>
          <CardHeader title={canResubmit ? 'Resubmit acceptance' : 'Submit acceptance'} />
          <CardBody>
            <Stepper steps={STEP_LABELS.map((label) => ({ key: label, label }))} current={step} onChange={setStep} />
            {step === 0 && (
              <div className="mt-4">
                <FileUpload
                  label="Acceptance document (PDF)"
                  value={file?.name || ''}
                  onChange={setFile}
                  accept="application/pdf,.pdf"
                />
                <p className="mt-2 text-xs text-slate-400">
                  The acceptance document is uploaded and stored securely; the coordinator or HOD reviews it before acceptance.
                </p>
              </div>
            )}
            {step === 1 && (
              <div className="mt-4 rounded-md border border-slate-100 bg-slate-50 px-3 py-2">
                <p className="text-sm text-slate-700">
                  Submitting <strong>{file?.name || 'acceptance.pdf'}</strong> ({formatBytes(file?.size || 0)})
                </p>
                <p className="mt-1 text-xs text-slate-500">Review: the coordinator or HOD reviews the letter.</p>
              </div>
            )}
            <div className="mt-4 flex gap-2">
              {step === 1 && (
                <Button variant="secondary" onClick={() => setStep(0)} disabled={busy}>
                  Back
                </Button>
              )}
              {step === 0 ? (
                <Button onClick={() => setStep(1)} disabled={!file}>
                  Continue
                </Button>
              ) : (
                <Button onClick={() => doSubmit(canResubmit)} loading={busy}>
                  {canResubmit ? 'Resubmit' : 'Submit'}
                </Button>
              )}
            </div>
          </CardBody>
        </Card>
      )}

      {isManager && ['SUBMITTED', 'UNDER_REVIEW', 'ACCEPTED'].includes(status) && (
        <Card>
          <CardHeader title="Acceptance review" subtitle="Review the submitted acceptance document, then verify or reject it." />
          <CardBody className="flex flex-wrap gap-2">
            {acceptance.document && (
              <div className="w-full rounded-md border border-slate-100 bg-slate-50 px-3 py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm text-slate-700">
                    <strong>{acceptance.document.fileName}</strong>{' '}
                    <span className="text-xs text-slate-400">
                      ({formatBytes(acceptance.document.fileSize || 0)}
                      {acceptance.document.uploadedAt ? ` · submitted ${formatDateTime(acceptance.document.uploadedAt)}` : ''})
                    </span>
                  </span>
                  <Button size="sm" variant="ghost" onClick={downloadSubmitted} loading={busy === 'download'}>
                    Download
                  </Button>
                </div>
                {acceptance.document.uploadedBy && (
                  <p className="mt-1 text-xs text-slate-500">Submitted by {fullName(acceptance.document.uploadedBy)}</p>
                )}
              </div>
            )}
            {status === 'SUBMITTED' && canManageAcceptance && (
              <Button onClick={() => coordinatorAction('review', reviewAcceptance, 'Acceptance moved under review')} loading={busy === 'review'}>
                Start review
              </Button>
            )}
            {status === 'UNDER_REVIEW' && canManageAcceptance && (
              <>
                <Button variant="danger" onClick={() => setRejectOpen(true)} disabled={!!busy}>
                  Reject
                </Button>
                <Button variant="success" onClick={() => coordinatorAction('verify', verifyAcceptance, 'Acceptance verified')} loading={busy === 'verify'}>
                  Verify
                </Button>
              </>
            )}
            {['SUBMITTED', 'UNDER_REVIEW'].includes(status) && !canManageAcceptance && (
              <p className="w-full text-xs text-slate-500">
                This acceptance cannot be reviewed while the placement is <strong>{placementStatus}</strong>.
                Acceptance is only reviewable while the placement is in LETTER_GENERATED.
              </p>
            )}
            {status === 'ACCEPTED' && placementStatus === 'COMPANY_ACCEPTED' && isCoordinator && (
              <Button variant="success" onClick={() => coordinatorAction('activate', activatePlacement, 'Placement activated')} loading={busy === 'activate'}>
                Activate placement
              </Button>
            )}
            {status === 'ACCEPTED' && placementStatus === 'COMPANY_ACCEPTED' && !isCoordinator && (
              <p className="w-full text-xs text-slate-500">
                Acceptance verified. Placement activation is performed by the Internship Coordinator.
              </p>
            )}
          </CardBody>
        </Card>
      )}

      <Modal
        open={rejectOpen}
        onClose={() => setRejectOpen(false)}
        title="Reject acceptance"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRejectOpen(false)} disabled={!!busy}>Cancel</Button>
            <Button
              variant="danger"
              loading={busy === 'reject'}
              disabled={!rejectReason.trim()}
              onClick={() => coordinatorAction('reject', (pid) => rejectAcceptance(pid, rejectReason), 'Acceptance rejected')}
            >
              Reject
            </Button>
          </div>
        }
      >
        <Textarea
          label="Rejection reason"
          required
          rows={3}
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          placeholder="Required"
        />
      </Modal>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Progress (server-computed counts)                                   */
/* ------------------------------------------------------------------ */

function ProgressTab({ placementId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await getInternshipProgress(placementId));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [placementId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <CenterSpinner message="Computing progress…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

  const att = data.attendance || {};
  const attTotal = att.total || 0;
  const attPresent = att.present || 0;

  return (
    <div className="grid max-w-3xl gap-4 md:grid-cols-2">
      {data.durationProgress && (
        <Card>
          <CardHeader title="Duration" />
          <CardBody>
            <ProgressBar value={data.durationProgress.percentComplete} max={100} />
            <p className="mt-1 text-xs text-slate-500">
              {data.durationProgress.elapsedDays} of {data.durationProgress.totalDays} days (
              {data.durationProgress.percentComplete}%)
            </p>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader title="Daily activities" />
        <CardBody className="space-y-1 text-sm text-slate-700">
          <p>Total: {data.dailyActivities.total}</p>
          <p>Draft: {data.dailyActivities.draft}</p>
          <p>Submitted: {data.dailyActivities.submitted}</p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Weekly reports" />
        <CardBody className="space-y-1 text-sm text-slate-700">
          <p>Total: {data.weeklyReports.total}</p>
          <p>Approved: {data.weeklyReports.approved}</p>
          <p>Latest week: {data.weeklyReports.latestWeek ?? '—'} ({data.weeklyReports.latestStatus ?? '—'})</p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Attendance" />
        <CardBody className="space-y-1 text-sm text-slate-700">
          <p>Records: {attTotal}</p>
          <p>Present: {attPresent} · Absent: {att.absent} · Late: {att.late} · Excused: {att.excused}</p>
          {attTotal > 0 && <p className="text-xs text-slate-500">Present rate: {Math.round((attPresent / attTotal) * 100)}%</p>}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Supervision visits" />
        <CardBody>
          <p className="text-sm text-slate-700">Total: {data.supervisionVisits.total}</p>
        </CardBody>
      </Card>

      {data.academicSupervisor && (
        <Card>
          <CardHeader title="Academic supervisor" />
          <CardBody>
            <p className="text-sm font-medium text-slate-800">{data.academicSupervisor.name}</p>
            <p className="text-xs text-slate-500">{data.academicSupervisor.specialization || '—'}</p>
          </CardBody>
        </Card>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* My supervisor (student)                                             */
/* ------------------------------------------------------------------ */

function SupervisorTab({ placementId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await getMySupervisor(placementId));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [placementId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <CenterSpinner message="Loading supervisor…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <p className="text-sm text-slate-500">No active academic supervisor assigned.</p>;

  const as = data.academicSupervisor;
  return (
    <div className="max-w-2xl">
      <Card>
        <CardHeader title="Academic supervisor" />
        <CardBody>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Field label="Name"><PersonName person={as?.user} /></Field>
            <Field label="Specialization">{as?.specialization || '—'}</Field>
            <Field label="Department">{as?.department?.name || '—'}</Field>
            <Field label="Assignment status"><StatusBadge status={data.status} /></Field>
            <Field label="Assigned at">{formatDate(data.approvedAt || data.assignedAt)}</Field>
            {data.notes && <Field label="Notes">{data.notes}</Field>}
          </dl>
        </CardBody>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Final result                                                        */
/* ------------------------------------------------------------------ */

function ResultTab({ placementId, isManager }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await getFinalResultByPlacement(placementId));
    } catch (err) {
      // 404 means no final result has been calculated yet — treat as empty, not an error
      if (err?.response?.status === 404) {
        setData(null);
      } else {
        setError(getErrorMessage(err));
      }
    } finally {
      setLoading(false);
    }
  }, [placementId]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <CenterSpinner message="Loading result…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const calculate = async () => {
    setBusy(true);
    try {
      await calculateFinalResult(placementId);
      toastSuccess('Result calculated');
      await load();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!data) {
    return (
      <div className="max-w-xl">
        <Card>
          <CardBody>
            <p className="text-sm text-slate-500">No final result computed.</p>
            {isManager && (
              <Button className="mt-3" onClick={calculate} loading={busy}>
                Calculate final result
              </Button>
            )}
          </CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-2xl">
      <Card>
        <CardHeader
          title="Final result"
          action={<Button variant="secondary" size="sm" onClick={calculate} loading={busy}>Recalculate</Button>}
        />
        <CardBody>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Field label="Status"><StatusBadge status={data.status} /></Field>
            <Field label="Final score">{data.finalScore ?? '—'}</Field>
            <Field label="Grade">{data.grade ?? '—'}</Field>
            <Field label="Company score">{data.companyScore ?? '—'}</Field>
            <Field label="Academic score">{data.academicScore ?? '—'}</Field>
            <Field label="Defense score">{data.defenseScore ?? '—'}</Field>
            <Field label="Calculated at">{formatDateTime(data.calculatedAt)}</Field>
            <Field label="Result ID">{data.id.slice(0, 8)}…</Field>
          </dl>
          {data.gradeConfig && (
            <p className="mt-3 text-xs text-slate-500">
              Weights — company {data.gradeConfig.companyWeight}% · academic {data.gradeConfig.academicWeight}% · defense {data.gradeConfig.defenseWeight}% · attendance {data.gradeConfig.attendanceWeight}%
            </p>
          )}
        </CardBody>
      </Card>
    </div>
  );
}