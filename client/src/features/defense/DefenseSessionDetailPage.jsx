import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  getDefenseSession,
  updateDefenseSession,
  startDefenseSession,
  completeDefenseSession,
  cancelDefenseSession,
  addPanelMember,
  removePanelMember,
  listScores,
  createScore,
  updateScore,
} from './api';
import { listPlacements } from '../placements/api';
import { listEligibleSupervisors } from '../supervisorAssignments/api';
import { listHodProfiles } from '../hodProfiles/api';
import { useAuthStore } from '../../stores/authStore';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Input, Select } from '../../components/ui/Form';
import SearchablePicker from '../../components/ui/SearchablePicker';
import { CenterSpinner } from '../../components/ui/Spinner';
import { EmptyState, ErrorState } from '../../components/ui/EmptyState';
import ProgressBar from '../../components/ui/ProgressBar';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';
import { humanizeStatus } from '../../constants';

const EDITABLE = ['SCHEDULED', 'IN_PROGRESS'];
const STATUS_HELP = {
  SCHEDULED: 'Session planned. Panel and scores can be prepared before it starts.',
  IN_PROGRESS: 'Session active. Panel members may record and revise their scores.',
  COMPLETED: 'Session finalized. Panel and scores are read-only.',
  CANCELLED: 'Session cancelled. Panel and scores are read-only.',
};

function toDatetimeLocal(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function placementLabel(scores, placementId) {
  const found = scores.find((s) => s.placement?.id === placementId);
  const u = found?.placement?.student?.user;
  return u ? `${u.firstName} ${u.lastName}`.trim() : 'Placement';
}

function PanelMemberForm({ onAdded }) {
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [form, setForm] = useState({ userId: '', role: 'MEMBER' });

  useEffect(() => {
    Promise.allSettled([
      listEligibleSupervisors({ limit: 100 }),
      listHodProfiles({ limit: 100 }),
    ]).then(([sup, hods]) => {
      const opts = [];
      if (sup.status === 'fulfilled') {
        for (const s of sup.value.data || []) {
          if (s.user) opts.push({ id: s.user.id, label: `${s.user.firstName} ${s.user.lastName} — Academic supervisor` });
        }
      }
      if (hods.status === 'fulfilled') {
        for (const h of hods.value.data || []) {
          if (h.user) opts.push({ id: h.user.id, label: `${h.user.firstName} ${h.user.lastName} — HOD` });
        }
      }
      setCandidates(opts);
      setLoading(false);
    });
  }, []);

  const submit = async () => {
    if (!form.userId) {
      setErr('Select a user to add.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await onAdded(form);
    } catch (error) {
      setErr(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {err && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{err}</p>}
      <Select
        label="User"
        required
        value={form.userId}
        onChange={(e) => setForm((f) => ({ ...f, userId: e.target.value }))}
        disabled={loading}
      >
        <option value="">{loading ? 'Loading eligible users…' : 'Select user'}</option>
        {candidates.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </Select>
      <Input
        label="Panel role"
        value={form.role}
        onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
        hint="For example, Chair or Member."
      />
      {!loading && candidates.length === 0 && (
        <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
          No eligible supervisors or HODs are available to add.
        </p>
      )}
      <div className="flex justify-end">
        <Button variant="brand" onClick={submit} loading={busy} disabled={loading}>Add member</Button>
      </div>
    </div>
  );
}

export default function DefenseSessionDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const canManage = user?.roles?.some((r) => ['COORDINATOR', 'HOD'].includes(r));

  const [session, setSession] = useState(null);
  const [scores, setScores] = useState([]);
  const [totals, setTotals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [panelOpen, setPanelOpen] = useState(false);
  const [scoreOpen, setScoreOpen] = useState(false);
  const [confirm, setConfirm] = useState(''); // start | complete | cancel | remove:{id}
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [originalDefenseDate, setOriginalDefenseDate] = useState('');
  const [scoreForm, setScoreForm] = useState({});
  const [scoreEditTarget, setScoreEditTarget] = useState(null);
  const [scoreEditValue, setScoreEditValue] = useState('');
  const [busy, setBusy] = useState(false);

  const member = session?.panelMembers?.find((m) => m.user?.id === user?.id);
  const canScore = !!member && EDITABLE.includes(session?.status);
  const panelMembers = session?.panelMembers || [];

  const load = async () => {
    setError('');
    try {
      const s = await getDefenseSession(id);
      setSession(s);
      const localDate = toDatetimeLocal(s.defenseDate);
      setEditForm({ defenseDate: localDate, location: s.location || '', maxScore: s.maxScore ?? '' });
      setOriginalDefenseDate(localDate);
      const scoreData = await listScores(id);
      setScores(scoreData?.data || []);
      setTotals(scoreData?.meta || []);
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  useEffect(() => {
    Promise.resolve()
      .then(() => setLoading(true))
      .then(load)
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div>
        <PageHeader backTo={() => navigate('/defense-sessions')} title="Defense session" subtitle="Loading session…" />
        <CenterSpinner message="Loading session…" />
      </div>
    );
  }
  if (error) {
    return (
      <div>
        <PageHeader backTo={() => navigate('/defense-sessions')} title="Defense session" subtitle="This session could not be loaded." />
        <ErrorState message={error} onRetry={() => { setLoading(true); load().finally(() => setLoading(false)); }} />
      </div>
    );
  }
  if (!session) {
    return (
      <div>
        <PageHeader backTo={() => navigate('/defense-sessions')} title="Defense session" />
        <EmptyState title="Session not found" description="This defense session is no longer available." />
      </div>
    );
  }

  const saveEdits = async () => {
    setBusy(true);
    try {
      await updateDefenseSession(id, {
        ...(editForm.defenseDate && editForm.defenseDate !== originalDefenseDate
          ? { defenseDate: new Date(editForm.defenseDate).toISOString() }
          : {}),
        ...(editForm.location !== undefined ? { location: editForm.location || undefined } : {}),
        ...(editForm.maxScore !== '' ? { maxScore: Number(editForm.maxScore) } : {}),
      });
      toastSuccess('Session updated');
      setEditOpen(false);
      await load();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const submitScore = async () => {
    if (!scoreForm.placementId || scoreForm.score === '' || scoreForm.score === undefined) {
      toastError('Select a placement and enter a score.');
      return;
    }
    setBusy(true);
    try {
      await createScore(id, {
        placementId: scoreForm.placementId,
        score: Number(scoreForm.score),
        comments: scoreForm.comments || undefined,
      });
      toastSuccess('Score recorded');
      setScoreOpen(false);
      setScoreForm({});
      await load();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const editScore = async (scoreId, next) => {
    setBusy(true);
    try {
      await updateScore(id, scoreId, next);
      toastSuccess('Score updated');
      setScoreEditTarget(null);
      await load();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const submitScoreEdit = async () => {
    if (scoreEditValue === '' || scoreEditValue === undefined) {
      toastError('Enter a new score.');
      return;
    }
    await editScore(scoreEditTarget.id, { score: Number(scoreEditValue) });
  };

  const runConfirm = async () => {
    setBusy(true);
    try {
      if (confirm === 'start') {
        await startDefenseSession(id);
        toastSuccess('Session started');
      } else if (confirm === 'complete') {
        await completeDefenseSession(id);
        toastSuccess('Session completed');
      } else if (confirm === 'cancel') {
        await cancelDefenseSession(id);
        toastSuccess('Session cancelled');
      } else if (confirm.startsWith('remove:')) {
        await removePanelMember(id, confirm.slice(7));
        toastSuccess('Panel member removed');
      }
      setConfirm('');
      await load();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        backTo={() => navigate('/defense-sessions')}
        title={session.department ? `Defense — ${session.department.name}` : 'Defense session'}
        subtitle={`${session.academicYear?.name || ''} · ${formatDateTime(session.defenseDate)}`}
        actions={<StatusBadge status={session.status} />}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-1">
          <Card>
            <CardHeader title="Session details" subtitle={STATUS_HELP[session.status] || 'Defense session details.'} />
            <CardBody>
              <dl className="space-y-2 text-sm">
                {[
                  ['Date', formatDateTime(session.defenseDate)],
                  ['Location', session.location],
                  ['Max score', session.maxScore],
                  ['Panellists', panelMembers.length],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs font-medium text-slate-500">{label}</dt>
                    <dd className="text-slate-800">{value ?? '—'}</dd>
                  </div>
                ))}
              </dl>
              {canManage && (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                  {EDITABLE.includes(session.status) && (
                    <Button variant="secondary" onClick={() => setEditOpen(true)}>Edit</Button>
                  )}
                  {session.status === 'SCHEDULED' && (
                    <Button variant="brand" onClick={() => setConfirm('start')}>Start</Button>
                  )}
                  {session.status === 'IN_PROGRESS' && (
                    <Button variant="success" onClick={() => setConfirm('complete')}>Complete</Button>
                  )}
                  {EDITABLE.includes(session.status) && (
                    <Button variant="danger" onClick={() => setConfirm('cancel')}>Cancel</Button>
                  )}
                </div>
              )}
              {!canManage && <p className="mt-3 text-xs text-slate-500">Session state changes are available to coordinators and HODs.</p>}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title={`Panel (${panelMembers.length})`}
              subtitle={canScore ? `You are on this panel as ${member?.role || 'a member'}.` : 'Assigned assessors for this session.'}
              actions={canManage && EDITABLE.includes(session.status) ? (
                <Button variant="secondary" size="sm" onClick={() => setPanelOpen(true)}>Add</Button>
              ) : null}
            />
            <CardBody className="p-0 sm:p-0">
              {panelMembers.length === 0 ? (
                <div className="p-5">
                  <EmptyState title="No panel members yet" description="Add eligible supervisors or HODs to this session." />
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {panelMembers.map((m) => (
                    <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-800">{m.user?.firstName} {m.user?.lastName}</p>
                        <Badge tone="slate" size="sm">{humanizeStatus(m.role)}</Badge>
                      </div>
                      {canManage && EDITABLE.includes(session.status) && (
                        <Button variant="danger" size="sm" onClick={() => setConfirm(`remove:${m.id}`)} disabled={busy}>
                          Remove
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Scores"
            subtitle={canScore
              ? 'Record and revise your score while the session is open.'
              : 'Scores are shown as recorded by panel members.'}
            actions={canScore ? (
              <Button variant="brand" size="sm" onClick={() => setScoreOpen(true)}>Record score</Button>
            ) : null}
          />
          <CardBody className="space-y-5">
            {scores.length === 0 && totals.length === 0 ? (
              <EmptyState title="No scores recorded yet" description="Scores will appear here as panel members submit them." />
            ) : (
              <>
                {scores.length > 0 && (
                  <section aria-label="Recorded scores">
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Recorded scores</h4>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                            <th scope="col" className="px-2 py-2 font-medium">Marker</th>
                            <th scope="col" className="px-2 py-2 font-medium">Placement</th>
                            <th scope="col" className="px-2 py-2 font-medium">Score</th>
                            <th scope="col" className="px-2 py-2 font-medium">Comments</th>
                            <th scope="col" className="px-2 py-2 font-medium"><span className="sr-only">Actions</span></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                          {scores.map((s) => (
                            <tr key={s.id}>
                              <td className="px-2 py-2.5 text-slate-800">{s.panelMember?.user?.firstName} {s.panelMember?.user?.lastName}</td>
                              <td className="px-2 py-2.5 text-slate-600">{placementLabel(scores, s.placementId)}</td>
                              <td className="px-2 py-2.5 font-medium tabular-nums text-slate-800">{s.score}</td>
                              <td className="px-2 py-2.5 text-slate-600">{s.comments || '—'}</td>
                              <td className="px-2 py-2.5 text-right">
                                {canScore && s.panelMember?.user?.id === user?.id && (
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => {
                                      setScoreEditTarget(s);
                                      setScoreEditValue(String(s.score));
                                    }}
                                  >
                                    Edit
                                  </Button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                {totals.length > 0 && (
                  <section aria-label="Score totals">
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Totals by placement</h4>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                            <th scope="col" className="px-2 py-2 font-medium">Placement</th>
                            <th scope="col" className="px-2 py-2 font-medium">Marks</th>
                            <th scope="col" className="px-2 py-2 font-medium">Total</th>
                            <th scope="col" className="px-2 py-2 font-medium">Max</th>
                            <th scope="col" className="px-2 py-2 font-medium">%</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                          {totals.map((t) => (
                            <tr key={t.placementId}>
                              <td className="px-2 py-2.5 text-slate-800">{placementLabel(scores, t.placementId)}</td>
                              <td className="px-2 py-2.5 tabular-nums text-slate-600">{t.panelCount}</td>
                              <td className="px-2 py-2.5 font-medium tabular-nums text-slate-800">{t.totalScore}</td>
                              <td className="px-2 py-2.5 tabular-nums text-slate-600">{t.totalMaximumScore ?? '—'}</td>
                              <td className="px-2 py-2.5 text-slate-600">
                                {t.percentage != null ? (
                                  <div className="flex items-center gap-2">
                                    <span className="tabular-nums">{t.percentage}%</span>
                                    <ProgressBar
                                      className="w-20"
                                      value={t.percentage}
                                      max={100}
                                      label={`${placementLabel(scores, t.placementId)}: ${t.percentage}%`}
                                      showLabel={false}
                                    />
                                  </div>
                                ) : '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}
              </>
            )}
          </CardBody>
        </Card>
      </div>

      <Modal
        open={panelOpen}
        onClose={() => setPanelOpen(false)}
        title="Add panel member"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setPanelOpen(false)} disabled={busy}>Cancel</Button>
          </div>
        }
      >
        <PanelMemberForm
          onAdded={async (payload) => {
            await addPanelMember(id, payload);
            toastSuccess('Panel member added');
            setPanelOpen(false);
            await load();
          }}
        />
      </Modal>

      <Modal
        open={scoreOpen}
        onClose={() => setScoreOpen(false)}
        title="Record score"
        size="md"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setScoreOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="brand" onClick={submitScore} loading={busy}>Save score</Button>
          </div>
        }
      >
        <div className="space-y-3">
          <SearchablePicker
            label="Placement"
            name="score-placement"
            value={scoreForm.placementId || ''}
            onChange={(placementId) => setScoreForm((f) => ({ ...f, placementId }))}
            fetcher={(p) => listPlacements(p)}
            baseParams={{ departmentId: session.departmentId }}
            getLabel={(p) =>
              `${p.student?.user?.firstName} ${p.student?.user?.lastName} — ${p.organization?.name || 'Org'}`
            }
            placeholder="Search student or organization…"
          />
          <Input
            type="number"
            label="Score"
            required
            step="0.01"
            value={scoreForm.score ?? ''}
            onChange={(e) => setScoreForm((f) => ({ ...f, score: e.target.value }))}
          />
          <Input
            label="Comments"
            value={scoreForm.comments || ''}
            onChange={(e) => setScoreForm((f) => ({ ...f, comments: e.target.value }))}
          />
        </div>
      </Modal>

      <Modal
        open={Boolean(scoreEditTarget)}
        onClose={() => setScoreEditTarget(null)}
        title="Edit score"
        size="sm"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setScoreEditTarget(null)} disabled={busy}>Cancel</Button>
            <Button variant="brand" onClick={submitScoreEdit} loading={busy}>Save changes</Button>
          </div>
        }
      >
        <p className="mb-3 text-sm text-slate-500">
          {scoreEditTarget ? `${placementLabel(scores, scoreEditTarget.placementId)} · current score ${scoreEditTarget.score}` : ''}
        </p>
        <Input
          type="number"
          label="New score"
          required
          step="0.01"
          value={scoreEditValue}
          onChange={(e) => setScoreEditValue(e.target.value)}
        />
      </Modal>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit session"
        size="md"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="brand" onClick={saveEdits} loading={busy}>Save changes</Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Input
            type="datetime-local"
            label="Defense date"
            value={editForm.defenseDate || ''}
            onChange={(e) => setEditForm((f) => ({ ...f, defenseDate: e.target.value }))}
            hint={`Current: ${formatDateTime(session.defenseDate)}. Leave unchanged to keep it.`}
          />
          <Input
            label="Location"
            value={editForm.location || ''}
            onChange={(e) => setEditForm((f) => ({ ...f, location: e.target.value }))}
          />
          <Input
            type="number"
            label="Max score"
            step="0.01"
            value={editForm.maxScore ?? ''}
            onChange={(e) => setEditForm((f) => ({ ...f, maxScore: e.target.value }))}
          />
        </div>
      </Modal>

      {confirm && (
        <ConfirmDialog
          open
          onClose={() => setConfirm('')}
          onConfirm={runConfirm}
          loading={busy}
          title={confirm.startsWith('remove:')
            ? 'Remove panel member?'
            : { start: 'Start session?', complete: 'Complete session?', cancel: 'Cancel session?' }[confirm]}
          message={confirm.startsWith('remove:')
            ? 'Their recorded scores will be deleted if any.'
            : confirm === 'complete'
              ? 'The session will be finalized and scores become read-only.'
              : 'Confirm this state change for the defense session.'}
          tone={confirm === 'cancel' || confirm.startsWith('remove:') ? 'danger' : 'primary'}
        />
      )}
    </div>
  );
}
