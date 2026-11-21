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
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Input, Select, Textarea } from '../../components/ui/Form';
import SearchablePicker from '../../components/ui/SearchablePicker';
import StatusBadge from '../../components/ui/StatusBadge';
import Badge from '../../components/ui/Badge';
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

const EMPTY_FORM = {
  placementId: '', weekNumber: '', weekStartDate: '', weekEndDate: '',
  summary: '', learningOutcomes: '', challenges: '', studentReflection: '',
};

const STATUS_OPTIONS = [
  ['DRAFT', 'Draft'],
  ['SUBMITTED', 'Submitted'],
  ['COMPANY_REVIEW', 'Company review'],
  ['APPROVED', 'Approved'],
];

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

  const canReview = isCompanySupervisor;
  const hasFilters = Boolean(params.status);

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
        actions={isStudent ? <Button variant="brand" onClick={() => { setForm({ ...EMPTY_FORM, weekStartDate: new Date().toISOString().slice(0, 10) }); setErr(''); setCreateOpen(true); }}>New report</Button> : null}
      />

      <Card className="mb-4">
        <CardBody className="grid gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end">
          <Select
            label="Status"
            className="w-full sm:w-48"
            value={params.status || ''}
            onChange={(e) => setFilter({ status: e.target.value || undefined })}
          >
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
          {hasFilters && (
            <Button variant="ghost" size="sm" className="self-end" onClick={() => setFilter({ status: undefined })}>
              Clear filters
            </Button>
          )}
        </CardBody>
      </Card>

      {error && (
        <div className="mb-4">
          <ErrorState message={getErrorMessage(error)} onRetry={() => refresh()} />
        </div>
      )}

      <Card>
        <CardHeader
          title="Submitted reports"
          subtitle={loading ? 'Loading reports…' : `${meta.total ?? data.length} weekly ${meta.total === 1 ? 'report' : 'reports'} matching the current filters`}
          action={canReview ? <Badge tone="blue">Company supervisor review</Badge> : null}
        />
        <CardBody className="p-0 sm:p-0">
          {loading ? (
            <div className="px-5 py-4"><SkeletonRow rows={6} /></div>
          ) : data.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No weekly reports"
                description={hasFilters ? 'No reports match the selected status. Try clearing the filter.' : isStudent ? 'Create a draft when you are ready to record your week.' : 'No reports have been submitted yet.'}
                action={isStudent && !hasFilters ? <Button onClick={() => { setForm({ ...EMPTY_FORM, weekStartDate: new Date().toISOString().slice(0, 10) }); setErr(''); setCreateOpen(true); }}>New report</Button> : null}
              />
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.map((r) => {
                const student = r.placement?.student?.user;
                const studentName = student ? `${student.firstName} ${student.lastName}` : 'Unknown student';
                const needsReview = canReview && (r.status === 'SUBMITTED' || r.status === 'COMPANY_REVIEW');
                const needsRevision = isStudent && r.status === 'RETURNED';
                return (
                  <li key={r.id} className="px-4 py-3.5 transition hover:bg-brand-50/40 sm:px-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                          <span className="text-sm font-semibold text-slate-900">Week {r.weekNumber}</span>
                          <span className="text-xs text-slate-500">
                            {formatDate(r.weekStartDate)} — {formatDate(r.weekEndDate)}
                          </span>
                          {!isStudent && (
                            <span className="text-xs text-slate-500">
                              {studentName}{r.placement?.organization?.name ? ` · ${r.placement.organization.name}` : ''}
                            </span>
                          )}
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <StatusBadge status={r.status} />
                          {needsReview && <Badge tone="amber">Awaiting your review</Badge>}
                          {needsRevision && <Badge tone="red">Revision requested</Badge>}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button variant="secondary" size="sm" onClick={() => setDetailTarget(r)} aria-label={`View week ${r.weekNumber} report`}>View</Button>
                        {isStudent && r.status === 'DRAFT' && (
                          <>
                            <Button variant="secondary" size="sm" onClick={() => openEdit(r)}>Edit</Button>
                            <Button variant="brand" size="sm" onClick={() => setSubmitTarget(r)}>Submit</Button>
                          </>
                        )}
                        {needsRevision && (
                          <>
                            <Button variant="secondary" size="sm" onClick={() => openEdit(r)}>Edit</Button>
                            <Button variant="brand" size="sm" onClick={() => setSubmitTarget(r)}>Resubmit</Button>
                          </>
                        )}
                        {needsReview && (
                          <>
                            <Button variant="brand" size="sm" onClick={() => setApproveTarget(r)} disabled={busy}>Approve</Button>
                            <Button variant="danger" size="sm" onClick={() => { setReturnTarget(r); setReturnReason(''); }} disabled={busy}>Return</Button>
                          </>
                        )}
                      </div>
                    </div>
                    <p className="mt-2 line-clamp-2 text-sm text-slate-600">{r.summary}</p>
                    {r.status === 'RETURNED' && r.rejectionReason && (
                      <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
                        <span className="font-semibold">Return reason:</span> {r.rejectionReason}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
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
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="brand" onClick={saveCreate} loading={busy}>Create draft</Button>
          </div>
        }
      >
        <ReportFields form={form} setForm={setForm} err={err} />
      </Modal>

      {editTarget && (
        <Modal
          open
          onClose={() => setEditTarget(null)}
          title={`Edit week ${editTarget.weekNumber} report`}
          size="md"
          footer={
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditTarget(null)} disabled={busy}>Cancel</Button>
              <Button variant="brand" onClick={saveEdit} loading={busy}>Save</Button>
            </div>
          }
        >
          <ReportFields form={form} setForm={setForm} err={err} noPlacement />
        </Modal>
      )}

      {submitTarget && (
        <ConfirmDialog
          open
          onClose={() => setSubmitTarget(null)}
          onConfirm={runSubmit}
          loading={busy}
          title="Submit report for review?"
          message="Your company supervisor will review this week's report. You can edit it only if it is returned."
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
          onClose={() => { setReturnTarget(null); setReturnReason(''); }}
          title="Return weekly report"
          size="sm"
          footer={
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => { setReturnTarget(null); setReturnReason(''); }} disabled={busy}>Cancel</Button>
              <Button variant="danger" onClick={runReturn} disabled={busy || !returnReason.trim()} loading={busy}>Return</Button>
            </div>
          }
        >
          <div className="space-y-3">
            <p className="text-sm text-slate-600">The report will be returned to the student with your reason.</p>
            <Textarea
              label="Reason (required)"
              required
              rows={3}
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              hint="Include what should be revised."
            />
          </div>
        </Modal>
      )}

      {detailTarget && (
        <Modal
          open
          onClose={() => setDetailTarget(null)}
          title={`Weekly report — week ${detailTarget.weekNumber}`}
          size="lg"
          footer={
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setDetailTarget(null)}>Close</Button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <DetailBlock label="Student" value={
                detailTarget.placement?.student?.user
                  ? `${detailTarget.placement.student.user.firstName} ${detailTarget.placement.student.user.lastName}`
                  : isStudent ? 'You' : null
              } />
              <DetailBlock label="Organization" value={detailTarget.placement?.organization?.name} />
              <DetailBlock label="Week range" value={`${formatDate(detailTarget.weekStartDate)} — ${formatDate(detailTarget.weekEndDate)}`} />
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Status</p>
                <div className="mt-1"><StatusBadge status={detailTarget.status} /></div>
              </div>
              <DetailBlock label="Submitted" value={detailTarget.submittedAt ? formatDate(detailTarget.submittedAt) : null} />
              <DetailBlock label="Reviewed" value={detailTarget.reviewedAt ? formatDate(detailTarget.reviewedAt) : null} />
            </div>
            <DetailBlock label="Summary" value={detailTarget.summary} />
            <DetailBlock label="Learning outcomes" value={detailTarget.learningOutcomes} />
            <DetailBlock label="Challenges" value={detailTarget.challenges} />
            <DetailBlock label="Student reflection" value={detailTarget.studentReflection} />
            {detailTarget.rejectionReason && (
              <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">Return reason</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-amber-900">{detailTarget.rejectionReason}</p>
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

function ReportFields({ form, setForm, err, noPlacement }) {
  return (
    <div className="space-y-3">
      {err && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{err}</p>}
      {!noPlacement && (
        <SearchablePicker
          label="Placement"
          name="weekly-report-placement"
          value={form.placementId || ''}
          onChange={(id) => setForm((f) => ({ ...f, placementId: id }))}
          fetcher={(p) => listPlacements({ ...p, statuses: 'ACTIVE' })}
          getLabel={(p) =>
            `${p.organization?.name || 'Placement'} · ${p.startDate ? new Date(p.startDate).toLocaleDateString() : '—'}`
          }
          placeholder="Search organization…"
          pageSize={10}
        />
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
