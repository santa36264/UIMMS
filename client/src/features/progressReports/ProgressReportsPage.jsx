import { useEffect, useState } from 'react';
import {
  listProgressReports, createProgressReport, updateProgressReport,
  submitProgressReport, approveProgressReport, returnProgressReport,
  mentorSignProgressReport,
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
import SearchablePicker from '../../components/ui/SearchablePicker';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

const TYPE_LABELS = { MONTHLY: 'Monthly Report', MILESTONE: 'Milestone Report' };
const REVIEWER_ROLES = ['ACADEMIC_SUPERVISOR', 'COORDINATOR', 'HOD'];

export default function ProgressReportsPage() {
  const user = useAuthStore(s => s.user);
  const isStudent = user?.roles?.includes('STUDENT');
  const canReview = user?.roles?.some(r => REVIEWER_ROLES.includes(r));

  const [selectedPlacement, setSelectedPlacement] = useState(null);
  const [placementId, setPlacementId] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [returnTarget, setReturnTarget] = useState(null);
  const [detailTarget, setDetailTarget] = useState(null);
  const [returnReason, setReturnReason] = useState('');
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    p => listProgressReports({ ...p, placementId }),
    { defaultParams: { limit: 10 } }
  );

  useEffect(() => { refresh(); }, [placementId]);

  const handlePlacementChange = (id, item) => {
    setPlacementId(id);
    setSelectedPlacement(id ? item : null);
  };

  const field = k => e => setForm(f => ({ ...f, [k]: e.target.value }));

  const openCreate = () => {
    const p = selectedPlacement;
    setForm({
      reportType: 'MONTHLY',
      monthNumber: '',
      periodStartDate: p?.startDate?.slice(0, 10) ?? '',
      periodEndDate: p?.expectedEndDate?.slice(0, 10) ?? '',
      summary: '',
      achievements: '',
      challenges: '',
      learningOutcomes: '',
    });
    setFormError('');
    setCreateOpen(true);
  };

  const saveCreate = async () => {
    if (!form.summary?.trim() || !form.periodStartDate || !form.periodEndDate) {
      setFormError('Summary, start date and end date are required.');
      return;
    }
    setBusy(true); setFormError('');
    try {
      await createProgressReport(placementId, {
        reportType: form.reportType,
        monthNumber: form.monthNumber ? Number(form.monthNumber) : undefined,
        milestoneLabel: form.milestoneLabel || undefined,
        periodStartDate: form.periodStartDate,
        periodEndDate: form.periodEndDate,
        summary: form.summary,
        achievements: form.achievements || undefined,
        challenges: form.challenges || undefined,
        learningOutcomes: form.learningOutcomes || undefined,
      });
      toastSuccess('Progress report created');
      setCreateOpen(false);
      refresh();
    } catch (e) { setFormError(getErrorMessage(e)); }
    finally { setBusy(false); }
  };

  const doSubmit = async (r) => {
    setBusy(true);
    try {
      await submitProgressReport(r.placementId, r.id);
      toastSuccess('Report submitted');
      refresh();
    } catch (e) { toastError(getErrorMessage(e)); }
    finally { setBusy(false); }
  };

  const doApprove = async (r) => {
    setBusy(true);
    try {
      await approveProgressReport(r.placementId, r.id);
      toastSuccess('Report approved');
      refresh();
    } catch (e) { toastError(getErrorMessage(e)); }
    finally { setBusy(false); }
  };

  const doReturn = async () => {
    if (!returnReason.trim()) return;
    setBusy(true);
    try {
      await returnProgressReport(returnTarget.placementId, returnTarget.id, returnReason);
      toastSuccess('Report returned for revision');
      setReturnTarget(null);
      setReturnReason('');
      refresh();
    } catch (e) { toastError(getErrorMessage(e)); }
    finally { setBusy(false); }
  };

  const doMentorSign = async (r) => {
    setBusy(true);
    try {
      await mentorSignProgressReport(r.placementId, r.id);
      toastSuccess('Report signed as mentor');
      refresh();
    } catch (e) { toastError(getErrorMessage(e)); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader
        title="Progress Reports"
        subtitle="Monthly and milestone internship progress reports."
        actions={
          isStudent && placementId
            ? <Button onClick={openCreate}>New report</Button>
            : null
        }
      />

      {/* Placement selector — server-searchable, never loads the full dataset */}
      <div className="mb-4">
        <SearchablePicker
          label="Placement filter"
          name="placement-filter"
          value={placementId}
          onChange={handlePlacementChange}
          fetcher={(p) => listPlacements(p)}
          getLabel={(p) =>
            `${p.student?.user ? `${p.student.user.firstName} ${p.student.user.lastName} — ` : ''}${p.organization?.name} (${p.status})`
          }
          placeholder="Search student or organization…"
          allowEmpty
          emptyLabel="All placements"
          autoSelectSingle
          className="max-w-xs"
        />
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        <Select value={params.reportType || ''} onChange={e => setFilter({ reportType: e.target.value || undefined })} className="w-40">
          <option value="">All types</option>
          <option value="MONTHLY">Monthly</option>
          <option value="MILESTONE">Milestone</option>
        </Select>
        <Select value={params.status || ''} onChange={e => setFilter({ status: e.target.value || undefined })} className="w-40">
          <option value="">All statuses</option>
          {['DRAFT','SUBMITTED','REVIEWED','APPROVED','RETURNED'].map(s => (
            <option key={s} value={s}>{s}</option>
          ))}
        </Select>
      </div>

      {error && <div className="mb-4"><ErrorState message={getErrorMessage(error)} onRetry={refresh} /></div>}

      <Card>
        <CardBody>
          {loading ? <SkeletonRow rows={5} /> :
           data.length === 0 ? (
            <EmptyState
              title="No progress reports"
              description="No reports yet."
                  action={isStudent ? <Button onClick={openCreate}>Create first report</Button> : null}
                />
               ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 text-[10px] uppercase tracking-wide text-slate-400">
                        <th className="px-2 py-2">Student</th>
                        <th className="px-2 py-2">Organization</th>
                        <th className="px-2 py-2">Type</th>
                        <th className="px-2 py-2">Period</th>
                        <th className="px-2 py-2">Month #</th>
                        <th className="px-2 py-2">Submitted</th>
                        <th className="px-2 py-2">Status</th>
                        <th className="px-2 py-2">Mentor signed</th>
                        <th className="px-2 py-2" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {data.map(r => (
                        <tr key={r.id} className="hover:bg-slate-50/60">
                          <td className="px-2 py-2.5 font-medium">
                            {r.placement?.student?.user
                              ? `${r.placement.student.user.firstName} ${r.placement.student.user.lastName}`
                              : '—'}
                          </td>
                          <td className="px-2 py-2.5 text-slate-600">{r.placement?.organization?.name || '—'}</td>
                          <td className="px-2 py-2.5 font-medium">{TYPE_LABELS[r.reportType] || r.reportType}</td>
                          <td className="px-2 py-2.5 text-slate-600">{formatDate(r.periodStartDate)} – {formatDate(r.periodEndDate)}</td>
                          <td className="px-2 py-2.5 text-slate-600">{r.monthNumber ?? r.milestoneLabel ?? '—'}</td>
                          <td className="px-2 py-2.5 text-slate-500">{r.submittedAt ? formatDate(r.submittedAt) : '—'}</td>
                          <td className="px-2 py-2.5"><StatusBadge status={r.status} /></td>
                          <td className="px-2 py-2.5 text-slate-500">{r.mentorSignedAt ? formatDate(r.mentorSignedAt) : '—'}</td>
                          <td className="px-2 py-2.5">
                            <div className="flex justify-end flex-wrap gap-1">
                              <Button size="sm" variant="secondary" onClick={() => setDetailTarget(r)}>View</Button>
                              {isStudent && (r.status === 'DRAFT' || r.status === 'RETURNED') && (
                                <Button size="sm" variant="secondary" onClick={() => doSubmit(r)} loading={busy}>Submit</Button>
                              )}
                              {canReview && r.status === 'SUBMITTED' && (
                                <>
                                  <Button size="sm" onClick={() => doApprove(r)} loading={busy}>Approve</Button>
                                  <Button size="sm" variant="secondary" onClick={() => { setReturnTarget(r); setReturnReason(''); }}>Return</Button>
                                </>
                              )}
                              {canReview && !r.mentorSignedAt && r.status === 'APPROVED' && (
                                <Button size="sm" variant="secondary" onClick={() => doMentorSign(r)} loading={busy}>Sign</Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
               )}
            </CardBody>
          </Card>

          <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPageChange={setPage} />

      {/* Create modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New progress report"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={saveCreate} loading={busy}>Create</Button>
          </div>
        }
      >
        <div className="space-y-3">
          {formError && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
          <Select label="Type" value={form.reportType || 'MONTHLY'} onChange={field('reportType')}>
            <option value="MONTHLY">Monthly Report</option>
            <option value="MILESTONE">Milestone Report</option>
          </Select>
          {form.reportType === 'MONTHLY' && (
            <Input type="number" label="Month number" min={1} value={form.monthNumber || ''} onChange={field('monthNumber')} />
          )}
          {form.reportType === 'MILESTONE' && (
            <Input label="Milestone label" placeholder="e.g. Mid-internship" value={form.milestoneLabel || ''} onChange={field('milestoneLabel')} />
          )}
          <div className="grid grid-cols-2 gap-3">
            <Input type="date" label="Period start" required value={form.periodStartDate || ''} onChange={field('periodStartDate')} />
            <Input type="date" label="Period end" required value={form.periodEndDate || ''} onChange={field('periodEndDate')} />
          </div>
          <Textarea label="Summary" required rows={3} value={form.summary || ''} onChange={field('summary')} placeholder="What did you do this month?" />
          <Textarea label="Achievements" rows={2} value={form.achievements || ''} onChange={field('achievements')} />
          <Textarea label="Challenges" rows={2} value={form.challenges || ''} onChange={field('challenges')} />
          <Textarea label="Learning outcomes" rows={2} value={form.learningOutcomes || ''} onChange={field('learningOutcomes')} />
        </div>
      </Modal>

      {/* Return modal */}
      {returnTarget && (
        <ConfirmDialog
          open
          title="Return report for revision"
          message={<Textarea label="Return reason" required rows={3} value={returnReason} onChange={e => setReturnReason(e.target.value)} placeholder="Explain what needs to be revised…" />}
          confirmLabel="Return"
          onConfirm={doReturn}
          onClose={() => { setReturnTarget(null); setReturnReason(''); }}
          loading={busy}
        />
      )}

      {/* Detail modal */}
      {detailTarget && (
        <Modal
          open
          onClose={() => setDetailTarget(null)}
          title={`${TYPE_LABELS[detailTarget.reportType] || 'Progress report'}${detailTarget.monthNumber ? ` — month ${detailTarget.monthNumber}` : ''}`}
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
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Period</p>
                <p className="text-sm text-slate-700">
                  {formatDate(detailTarget.periodStartDate)} – {formatDate(detailTarget.periodEndDate)}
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
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Mentor signed</p>
                <p className="text-sm text-slate-700">{detailTarget.mentorSignedAt ? formatDate(detailTarget.mentorSignedAt) : '—'}</p>
              </div>
            </div>
            <DetailBlock label="Summary" value={detailTarget.summary} />
            <DetailBlock label="Achievements" value={detailTarget.achievements} />
            <DetailBlock label="Challenges" value={detailTarget.challenges} />
            <DetailBlock label="Learning outcomes" value={detailTarget.learningOutcomes} />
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
