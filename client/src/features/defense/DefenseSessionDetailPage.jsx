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
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Input, Select } from '../../components/ui/Form';
import SearchablePicker from '../../components/ui/SearchablePicker';
import { CenterSpinner } from '../../components/ui/Spinner';
import { ErrorState } from '../../components/ui/EmptyState';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

const EDITABLE = ['SCHEDULED', 'IN_PROGRESS'];

function placementLabel(scores, placementId) {
  const found = scores.find((s) => s.placement?.id === placementId);
  const u = found?.placement?.student?.user;
  return u ? `${u.firstName} ${u.lastName}`.trim() : 'Placement';
}

function PanelMemberForm({ onAdded }) {
  const [candidates, setCandidates] = useState([]);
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
      {err && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      <Select label="User" required value={form.userId} onChange={(e) => setForm((f) => ({ ...f, userId: e.target.value }))}>
        <option value="">Select user</option>
        {candidates.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </Select>
      <Input label="Role" value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))} />
      <div className="flex justify-end gap-2">
        <Button onClick={submit} loading={busy}>Add member</Button>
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
  const [scoreForm, setScoreForm] = useState({});
  const [busy, setBusy] = useState(false);

  const member = session?.panelMembers?.find((m) => m.user?.id === user.id);
  const canScore = !!member && EDITABLE.includes(session.status);

  const load = async () => {
    try {
      const s = await getDefenseSession(id);
      setSession(s);
      setEditForm({ defenseDate: '', location: s.location || '', maxScore: s.maxScore ?? '' });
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

  if (loading) return <CenterSpinner message="Loading session…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!session) return null;

  const saveEdits = async () => {
    setBusy(true);
    try {
      await updateDefenseSession(id, {
        ...(editForm.defenseDate ? { defenseDate: new Date(editForm.defenseDate).toISOString() } : {}),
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
      await load();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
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
            <CardHeader title="Details" />
            <CardBody>
              <dl className="space-y-2 text-sm">
                {[
                  ['Date', formatDateTime(session.defenseDate)],
                  ['Location', session.location],
                  ['Max score', session.maxScore],
                  ['Panellists', session.panelMembers?.length ?? 0],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs font-medium text-slate-500">{label}</dt>
                    <dd className="text-slate-800">{value ?? '—'}</dd>
                  </div>
                ))}
              </dl>
              {canManage && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {EDITABLE.includes(session.status) && (
                    <Button variant="secondary" onClick={() => setEditOpen(true)}>Edit</Button>
                  )}
                  {session.status === 'SCHEDULED' && (
                    <Button variant="secondary" onClick={() => setConfirm('start')}>Start</Button>
                  )}
                  {session.status === 'IN_PROGRESS' && (
                    <Button variant="secondary" onClick={() => setConfirm('complete')}>Complete</Button>
                  )}
                  {['SCHEDULED', 'IN_PROGRESS'].includes(session.status) && (
                    <Button variant="danger" onClick={() => setConfirm('cancel')}>Cancel</Button>
                  )}
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={`Panel (${session.panelMembers?.length ?? 0})`} actions={canManage && EDITABLE.includes(session.status) ? <Button variant="secondary" size="sm" onClick={() => setPanelOpen(true)}>Add</Button> : null} />
            <CardBody>
              {!session.panelMembers?.length && <p className="text-sm text-slate-500">No panel members yet.</p>}
              <ul className="divide-y divide-slate-50">
                {session.panelMembers.map((m) => (
                  <li key={m.id} className="flex items-center justify-between py-2">
                    <div>
                      <p className="text-sm font-medium text-slate-800">{m.user?.firstName} {m.user?.lastName}</p>
                      <p className="text-xs text-slate-500">{m.role}</p>
                    </div>
                    {canManage && EDITABLE.includes(session.status) && (
                      <Button variant="danger" size="sm" onClick={() => setConfirm(`remove:${m.id}`)} disabled={busy}>Remove</Button>
                    )}
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        </div>

        <Card className="lg:col-span-2">
          <CardHeader title="Scores" actions={canScore ? <Button variant="secondary" size="sm" onClick={() => setScoreOpen(true)}>Record score</Button> : null} />
          <CardBody>
            {scores.length === 0 && totals.length === 0 && <p className="text-sm text-slate-500">No scores recorded yet.</p>}
            {scores.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                      <th className="px-2 py-2 font-medium">Marker</th>
                      <th className="px-2 py-2 font-medium">Score</th>
                      <th className="px-2 py-2 font-medium">Comments</th>
                      <th className="px-2 py-2 font-medium" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {scores.map((s) => (
                      <tr key={s.id}>
                        <td className="px-2 py-2.5 text-slate-800">{s.panelMember?.user?.firstName} {s.panelMember?.user?.lastName}</td>
                        <td className="px-2 py-2.5 font-medium text-slate-800">{s.score}</td>
                        <td className="px-2 py-2.5 text-slate-600">{s.comments || '—'}</td>
                        <td className="px-2 py-2.5 text-right">
                          {canScore && s.panelMember?.user?.id === user.id && (
                            <button
                              type="button"
                              className="rounded px-2 py-1 text-xs text-indigo-600 hover:bg-indigo-50"
                              onClick={() => {
                                const v = window.prompt('New score', String(s.score));
                                if (v !== null && v !== '') editScore(s.id, { score: Number(v) });
                              }}
                            >
                              Edit
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {totals.length > 0 && (
              <div className="mt-4">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                        <th className="px-2 py-2 font-medium">Placement</th>
                        <th className="px-2 py-2 font-medium">Marks</th>
                        <th className="px-2 py-2 font-medium">Total</th>
                        <th className="px-2 py-2 font-medium">Max</th>
                        <th className="px-2 py-2 font-medium">%</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {totals.map((t) => (
                        <tr key={t.placementId}>
                          <td className="px-2 py-2.5 text-slate-800">{placementLabel(scores, t.placementId)}</td>
                          <td className="px-2 py-2.5 text-slate-600">{t.panelCount}</td>
                          <td className="px-2 py-2.5 font-medium text-slate-800">{t.totalScore}</td>
                          <td className="px-2 py-2.5 text-slate-600">{t.totalMaximumScore ?? '—'}</td>
                          <td className="px-2 py-2.5 text-slate-600">{t.percentage != null ? `${t.percentage}%` : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <Modal open={panelOpen} onClose={() => setPanelOpen(false)} title="Add panel member" size="sm"
        footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setPanelOpen(false)} disabled={busy}>Cancel</Button><Button variant="secondary" onClick={() => setPanelOpen(false)} disabled={busy}>Close</Button></div>}>
        <PanelMemberForm onAdded={async (payload) => { await addPanelMember(id, payload); toastSuccess('Panel member added'); setPanelOpen(false); await load(); }} />
      </Modal>

      <Modal open={scoreOpen} onClose={() => setScoreOpen(false)} title="Record score" size="sm"
        footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setScoreOpen(false)} disabled={busy}>Cancel</Button><Button onClick={submitScore} loading={busy}>Save</Button></div>}>
        <div className="space-y-3">
          <SearchablePicker
            label="Placement"
            name="score-placement"
            value={scoreForm.placementId || ''}
            onChange={(id) => setScoreForm((f) => ({ ...f, placementId: id }))}
            fetcher={(p) => listPlacements(p)}
            baseParams={{ departmentId: session.departmentId }}
            getLabel={(p) =>
              `${p.student?.user?.firstName} ${p.student?.user?.lastName} — ${p.organization?.name || 'Org'}`
            }
            placeholder="Search student or organization…"
          />
          <Input type="number" label="Score" required step="0.01" value={scoreForm.score ?? ''} onChange={(e) => setScoreForm((f) => ({ ...f, score: e.target.value }))} />
          <Input label="Comments" value={scoreForm.comments || ''} onChange={(e) => setScoreForm((f) => ({ ...f, comments: e.target.value }))} />
        </div>
      </Modal>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit session" size="sm"
        footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setEditOpen(false)} disabled={busy}>Cancel</Button><Button onClick={saveEdits} loading={busy}>Save</Button></div>}>
        <div className="space-y-3">
          <Select label="Defense date" value={''} disabled>
            <option value="">Use the "Edit" inputs below</option>
          </Select>
          <Input type="datetime-local" label="Defense date" defaultValue={formatDateTime(session.defenseDate)} onChange={(e) => setEditForm((f) => ({ ...f, defenseDate: e.target.value }))} />
          <Input label="Location" value={editForm.location} onChange={(e) => setEditForm((f) => ({ ...f, location: e.target.value }))} />
          <Input type="number" label="Max score" step="0.01" value={editForm.maxScore} onChange={(e) => setEditForm((f) => ({ ...f, maxScore: e.target.value }))} />
        </div>
      </Modal>

      {confirm && (
        <ConfirmDialog
          open
          onClose={() => setConfirm('')}
          onConfirm={runConfirm}
          loading={busy}
          title={confirm.startsWith('remove:') ? 'Remove panel member?' : { start: 'Start session?', complete: 'Complete session?', cancel: 'Cancel session?' }[confirm]}
          message={confirm.startsWith('remove:') ? 'Their recorded scores will be deleted if any.' : 'Confirm this state change for the defense session.'}
        />
      )}
    </div>
  );
}