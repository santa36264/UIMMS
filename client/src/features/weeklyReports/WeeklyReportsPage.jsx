import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  listReports,
  createReport,
  updateReport,
  submitReport,
  approveReport,
  returnReport,
} from './api';
import { listPlacements } from '../placements/api';
import { useAuthStore } from '../../stores/authStore';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Input, Select, Textarea } from '../../components/ui/Form';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

const EMPTY_FORM = {
  placementId: '', weekNumber: '', weekStartDate: '', weekEndDate: '',
  summary: '', learningOutcomes: '', challenges: '', studentReflection: '',
};

export default function WeeklyReportsPage() {
  const user = useAuthStore((s) => s.user);
  const isStudent = user?.roles?.includes('STUDENT');
  const isCompanySupervisor = user?.roles?.includes('COMPANY_SUPERVISOR');
  const [searchParams] = useSearchParams();

  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listReports(p),
    { defaultParams: { limit: 10 } }
  );

  // G3 Attention drill-down: honour a status from the URL so attention cards
  // can land on a server-scoped, paginated list. RETURNED is deliberately NOT
  // honoured — the RETURNED filter is removed from the UI (UX decision), so a
  // stale ?status=RETURNED URL must not re-apply it (avoids the error path).
  useEffect(() => {
    const status = searchParams.get('status');
    if (status && status !== 'RETURNED') setFilter({ status });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [placements, setPlacements] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [submitTarget, setSubmitTarget] = useState(null);
  const [approveTarget, setApproveTarget] = useState(null);
  const [returnTarget, setReturnTarget] = useState(null);
  const [detailTarget, setDetailTarget] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [returnReason, setReturnReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (isStudent) {
      listPlacements({ limit: 100 })
        .then((body) => setPlacements((body.data || []).filter((p) => ['ACTIVE'].includes(p.status))))
        .catch(() => setPlacements([]));
    }
  }, [isStudent]);

  const saveCreate = async () => {
    if (!form.placementId || !form.weekNumber || !form.weekStartDate || !form.weekEndDate || !form.summary?.trim()) {
      setErr('Placement, week number, week range and summary are required.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await createReport({
        placementId: form.placementId,
        weekNumber: Number(form.weekNumber),
        weekStartDate: form.weekStartDate,
        weekEndDate: form.weekEndDate,
        summary: form.summary,
        learningOutcomes: form.learningOutcomes || undefined,
        challenges: form.challenges || undefined,
        studentReflection: form.studentReflection || undefined,
      });
      toastSuccess('Report draft created');
      setCreateOpen(false);
      setForm(EMPTY_FORM);
      refresh();
    } catch (error) {
      setErr(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async () => {
    setBusy(true);
    setErr('');
    try {
      await updateReport(editTarget.id, {
        weekNumber: form.weekNumber ? Number(form.weekNumber) : undefined,
        weekStartDate: form.weekStartDate || undefined,
        weekEndDate: form.weekEndDate || undefined,
        summary: form.summary || undefined,
        learningOutcomes: form.learningOutcomes || undefined,
        challenges: form.challenges || undefined,
        studentReflection: form.studentReflection || undefined,
      });
      toastSuccess('Report updated');
      setEditTarget(null);
      refresh();
    } catch (error) {
      setErr(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const runSubmit = async () => {
    setBusy(true);
    try {
      await submitReport(submitTarget.id);
      toastSuccess('Report submitted to your company supervisor');
      setSubmitTarget(null);
      refresh();
    } catch (error) {
      toastError(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const runApprove = async () => {
    setBusy(true);
    try {
      await approveReport(approveTarget.id);
      toastSuccess('Report approved');
      setApproveTarget(null);
      refresh();
    } catch (error) {
      toastError(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const runReturn = async () => {
    if (!returnReason.trim()) return;
    setBusy(true);
    try {
      await returnReport(returnTarget.id, returnReason);
      toastSuccess('Report returned to student');
      setReturnTarget(null);
      setReturnReason('');
      refresh();
    } catch (error) {
      toastError(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (r) => {
    setForm({
      placementId: r.placementId,
      weekNumber: r.weekNumber,
      weekStartDate: (r.weekStartDate || '').slice(0, 10),
      weekEndDate: (r.weekEndDate || '').slice(0, 10),
      summary: r.summary || '',
      learningOutcomes: r.learningOutcomes || '',
      challenges: r.challenges || '',
      studentReflection: r.studentReflection || '',
    });
    setErr('');
    setEditTarget(r);
  };

  return (
    <div>
      <PageHeader
        title="Weekly reports"
        subtitle={isCompanySupervisor ? 'Reports submitted by your students.' : isStudent ? 'Your weekly internship reports.' : 'Weekly reports across the internship program.'}
        actions={isStudent ? <Button onClick={() => { setForm({ ...EMPTY_FORM, weekStartDate: new Date().toISOString().slice(0, 10) }); setErr(''); setCreateOpen(true); }}>New report</Button> : null}
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select className="w-40" value={params.status || ''} onChange={(e) => setFilter({ status: e.target.value || undefined })}>
          <option value="">All statuses</option>
          <option value="DRAFT">Draft</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="COMPANY_REVIEW">Company review</option>
          <option value="APPROVED">Approved</option>
        </Select>
      </div>

      {error && (
        <div className="mb-4">
          <ErrorState message={getErrorMessage(error)} onRetry={() => refresh()} />
        </div>
      )}

      <Card>
        <CardBody>
          {loading ? (
            <SkeletonRow rows={6} />
          ) : data.length === 0 ? (
            <EmptyState title="No weekly reports" description="No reports match the current filters." />
          ) : (
            <div className="space-y-3">
              {data.map((r) => (
                <div key={r.id} className="rounded-md border border-slate-100 px-3 py-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <span className="text-sm font-medium text-slate-800">Week {r.weekNumber}</span>
                      <span className="ml-2 text-xs text-slate-400">
                        {formatDate(r.weekStartDate)} — {formatDate(r.weekEndDate)}
                      </span>
                      {!isStudent && (
                        <span className="ml-2 text-xs text-slate-500">
                          {r.placement?.student?.user
                            ? `${r.placement.student.user.firstName} ${r.placement.student.user.lastName}`
                            : 'Unknown student'}
                          {r.placement?.organization?.name ? ` · ${r.placement.organization.name}` : ''}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={r.status} />
                      <Button variant="secondary" size="sm" onClick={() => setDetailTarget(r)}>View</Button>
                      {isStudent && r.status === 'DRAFT' && (
                        <>
                          <Button variant="secondary" size="sm" onClick={() => openEdit(r)}>Edit</Button>
                          <Button size="sm" onClick={() => setSubmitTarget(r)}>Submit</Button>
                        </>
                      )}
                      {isStudent && r.status === 'RETURNED' && (
                        <div className="flex items-center gap-2">
                          <Button variant="secondary" size="sm" onClick={() => openEdit(r)}>Edit</Button>
                          <Button size="sm" onClick={() => setSubmitTarget(r)}>Resubmit</Button>
                        </div>
                      )}
                      {isCompanySupervisor && (r.status === 'SUBMITTED' || r.status === 'COMPANY_REVIEW') && (
                        <>
                          <Button size="sm" onClick={() => setApproveTarget(r)}>Approve</Button>
                          <Button variant="danger" size="sm" onClick={() => { setReturnTarget(r); setReturnReason(''); }}>Return</Button>
                        </>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-slate-600">{r.summary}</p>
                  {r.status === 'RETURNED' && r.rejectionReason && (
                    <p className="mt-1 text-xs text-red-600">Return reason: {r.rejectionReason}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPageChange={setPage} />

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New weekly report"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={saveCreate} loading={busy}>Create draft</Button>
          </div>
        }
      >
        <ReportFields form={form} setForm={setForm} placements={placements} err={err} />
      </Modal>

      {editTarget && (
        <Modal
          open
          onClose={() => setEditTarget(null)}
          title={`Edit week ${editTarget.weekNumber} report`}
          size="md"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditTarget(null)} disabled={busy}>Cancel</Button>
              <Button onClick={saveEdit} loading={busy}>Save</Button>
            </div>
          }
        >
          <ReportFields form={form} setForm={setForm} err={err} placements={[]} noPlacement />
        </Modal>
      )}

      {submitTarget && (
        <ConfirmDialog
          open
          onClose={() => setSubmitTarget(null)}
          onConfirm={runSubmit}
          loading={busy}
          title="Submit report for review?"
          message="Your company supervisor will review this week's report."
        />
      )}

      {approveTarget && (
        <ConfirmDialog
          open
          onClose={() => setApproveTarget(null)}
          onConfirm={runApprove}
          loading={busy}
          title="Approve weekly report?"
          message="The approved report will be marked as approved for this student."
        />
      )}

      {returnTarget && (
        <Modal
          open
          onClose={() => setReturnTarget(null)}
          title="Return weekly report"
          size="sm"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setReturnTarget(null)} disabled={busy}>Cancel</Button>
              <Button variant="danger" onClick={runReturn} disabled={busy || !returnReason.trim()} loading={busy}>Return</Button>
            </div>
          }
        >
          <Textarea label="Reason (required)" required rows={3} value={returnReason} onChange={(e) => setReturnReason(e.target.value)} />
        </Modal>
      )}

      {detailTarget && (
        <Modal
          open
          onClose={() => setDetailTarget(null)}
          title={`Weekly report — week ${detailTarget.weekNumber}`}
          size="lg"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDetailTarget(null)}>Close</Button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Student</p>
                <p className="text-sm text-slate-700">
                  {detailTarget.placement?.student?.user
                    ? `${detailTarget.placement.student.user.firstName} ${detailTarget.placement.student.user.lastName}`
                    : isStudent ? 'You' : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Organization</p>
                <p className="text-sm text-slate-700">{detailTarget.placement?.organization?.name || '—'}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Week range</p>
                <p className="text-sm text-slate-700">
                  {formatDate(detailTarget.weekStartDate)} — {formatDate(detailTarget.weekEndDate)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Status</p>
                <div className="mt-1"><StatusBadge status={detailTarget.status} /></div>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Submitted</p>
                <p className="text-sm text-slate-700">{detailTarget.submittedAt ? formatDate(detailTarget.submittedAt) : '—'}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Reviewed</p>
                <p className="text-sm text-slate-700">{detailTarget.reviewedAt ? formatDate(detailTarget.reviewedAt) : '—'}</p>
              </div>
            </div>
            <DetailBlock label="Summary" value={detailTarget.summary} />
            <DetailBlock label="Learning outcomes" value={detailTarget.learningOutcomes} />
            <DetailBlock label="Challenges" value={detailTarget.challenges} />
            <DetailBlock label="Student reflection" value={detailTarget.studentReflection} />
            {detailTarget.rejectionReason && (
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Return reason</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-red-600">{detailTarget.rejectionReason}</p>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}

function DetailBlock({ label, value }) {
  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{value?.trim() || <span className="text-slate-400">Not provided</span>}</p>
    </div>
  );
}

function ReportFields({ form, setForm, placements, err, noPlacement }) {
  return (
    <div className="space-y-3">
      {err && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      {!noPlacement && (
        <Select label="Placement" required value={form.placementId || ''} onChange={(e) => setForm((f) => ({ ...f, placementId: e.target.value }))}>
          <option value="">Select placement</option>
          {placements.map((p) => (
            <option key={p.id} value={p.id}>
              {p.organization?.name || 'Placement'} · {p.startDate ? new Date(p.startDate).toLocaleDateString() : '—'}
            </option>
          ))}
        </Select>
      )}
      <Input type="number" label="Week number" required min={1} value={form.weekNumber || ''} onChange={(e) => setForm((f) => ({ ...f, weekNumber: e.target.value }))} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Input type="date" label="Week start" required value={form.weekStartDate || ''} onChange={(e) => setForm((f) => ({ ...f, weekStartDate: e.target.value }))} />
        <Input type="date" label="Week end" required value={form.weekEndDate || ''} onChange={(e) => setForm((f) => ({ ...f, weekEndDate: e.target.value }))} />
      </div>
      <Textarea label="Summary" required rows={3} value={form.summary || ''} onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))} />
      <Textarea label="Learning outcomes" rows={2} value={form.learningOutcomes || ''} onChange={(e) => setForm((f) => ({ ...f, learningOutcomes: e.target.value }))} />
      <Textarea label="Challenges" rows={2} value={form.challenges || ''} onChange={(e) => setForm((f) => ({ ...f, challenges: e.target.value }))} />
      <Textarea label="Student reflection" rows={2} value={form.studentReflection || ''} onChange={(e) => setForm((f) => ({ ...f, studentReflection: e.target.value }))} />
    </div>
  );
}