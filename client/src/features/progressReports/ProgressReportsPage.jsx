import { useEffect, useState } from 'react';
import {
  listProgressReports, createProgressReport,
  submitProgressReport, approveProgressReport, returnProgressReport,
  mentorSignProgressReport,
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
import { Input, Select, Textarea } from '../../components/ui/Form';
import SearchablePicker from '../../components/ui/SearchablePicker';
import StatusBadge from '../../components/ui/StatusBadge';
import Badge from '../../components/ui/Badge';
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

const TYPE_LABELS = { MONTHLY: 'Monthly Report', MILESTONE: 'Milestone Report' };
const REVIEWER_ROLES = ['ACADEMIC_SUPERVISOR', 'COORDINATOR', 'HOD'];
const STATUS_OPTIONS = ['DRAFT', 'SUBMITTED', 'REVIEWED', 'APPROVED', 'RETURNED'];

export default function ProgressReportsPage() {
  const user = useAuthStore(s => s.user);
  const isStudent = user?.roles?.includes('STUDENT');
  const canReview = user?.roles?.some(r => REVIEWER_ROLES.includes(r));

  const [selectedPlacement, setSelectedPlacement] = useState(null);
  const [placementId, setPlacementId] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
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

  const hasFilters = Boolean(params.reportType || params.status || placementId);

  const handlePlacementChange = (id, item) => {
    setPlacementId(id);
    setSelectedPlacement(id ? item : null);
  };

  const clearFilters = () => {
    setFilter({ reportType: undefined, status: undefined });
    handlePlacementChange('', null);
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
            ? <Button variant="brand" onClick={openCreate}>New report</Button>
            : null
        }
      />

      {/* Placement selector — server-searchable, never loads the full dataset */}
      <Card className="mb-4">
        <CardHeader title="Filters" subtitle="Reports are server-scoped to the selected placement." />
        <CardBody className="space-y-3">
          <SearchablePicker
            label="Placement"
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
            className="max-w-md"
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end">
            <Select label="Report type" value={params.reportType || ''} onChange={e => setFilter({ reportType: e.target.value || undefined })} className="w-full sm:w-44">
              <option value="">All types</option>
              <option value="MONTHLY">Monthly</option>
              <option value="MILESTONE">Milestone</option>
            </Select>
            <Select label="Status" value={params.status || ''} onChange={e => setFilter({ status: e.target.value || undefined })} className="w-full sm:w-44">
              <option value="">All statuses</option>
              {STATUS_OPTIONS.map(s => <option key={s} value={s}>{s.charAt(0) + s.slice(1).toLowerCase()}</option>)}
            </Select>
            {hasFilters && <Button variant="ghost" size="sm" className="self-end" onClick={clearFilters}>Clear filters</Button>}
          </div>
        </CardBody>
      </Card>

      {error && <div className="mb-4"><ErrorState message={getErrorMessage(error)} onRetry={refresh} /></div>}

      <Card>
        <CardHeader
          title="Reports"
          subtitle={loading ? 'Loading reports…' : `${meta.total ?? data.length} progress ${meta.total === 1 ? 'report' : 'reports'} matching the current filters`}
          action={canReview ? <Badge tone="blue">Review access</Badge> : null}
        />
        <CardBody className="p-0 sm:p-0">
          {loading ? (
            <div className="px-5 py-4"><SkeletonRow rows={5} /></div>
          ) : data.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No progress reports"
                description={isStudent && !placementId ? 'Select your placement to create a report.' : 'No reports match the current filters.'}
                action={isStudent && placementId ? <Button onClick={openCreate}>Create first report</Button> : null}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[10px] uppercase tracking-wide text-slate-500">
                    <th scope="col" className="px-3 py-2 font-semibold">Student</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Organization</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Type</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Period</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Month / milestone</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Submitted</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Status</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Mentor signed</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.map(r => (
                    <tr key={r.id} className="hover:bg-brand-50/40">
                      <td className="px-3 py-2.5 font-medium text-slate-800">
                        {r.placement?.student?.user
                          ? `${r.placement.student.user.firstName} ${r.placement.student.user.lastName}`
                          : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{r.placement?.organization?.name || '—'}</td>
                      <td className="px-3 py-2.5 font-medium text-slate-700">{TYPE_LABELS[r.reportType] || r.reportType}</td>
                      <td className="px-3 py-2.5 text-slate-600">{formatDate(r.periodStartDate)} – {formatDate(r.periodEndDate)}</td>
                      <td className="px-3 py-2.5 text-slate-600">{r.monthNumber ?? r.milestoneLabel ?? '—'}</td>
                      <td className="px-3 py-2.5 text-slate-500">{r.submittedAt ? formatDate(r.submittedAt) : '—'}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StatusBadge status={r.status} />
                          {canReview && r.status === 'SUBMITTED' && <Badge tone="amber">Review required</Badge>}
                          {r.status === 'RETURNED' && <Badge tone="red">Revision requested</Badge>}
                          {canReview && r.status === 'APPROVED' && !r.mentorSignedAt && <Badge tone="blue">Signature due</Badge>}
                        </div>
                        {r.status === 'RETURNED' && r.rejectionReason && (
                          <p className="mt-1 max-w-xs text-xs text-amber-700" title={r.rejectionReason}>Returned: {r.rejectionReason}</p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-slate-500">{r.mentorSignedAt ? formatDate(r.mentorSignedAt) : '—'}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap justify-end gap-1">
                          <Button size="sm" variant="secondary" onClick={() => setDetailTarget(r)} aria-label="View progress report">View</Button>
                          {isStudent && (r.status === 'DRAFT' || r.status === 'RETURNED') && (
                            <Button size="sm" variant="brand" onClick={() => doSubmit(r)} loading={busy} disabled={busy}>Submit</Button>
                          )}
                          {canReview && r.status === 'SUBMITTED' && (
                            <>
                              <Button size="sm" variant="brand" onClick={() => doApprove(r)} loading={busy} disabled={busy}>Approve</Button>
                              <Button size="sm" variant="secondary" onClick={() => { setReturnTarget(r); setReturnReason(''); }} disabled={busy}>Return</Button>
                            </>
                          )}
                          {canReview && !r.mentorSignedAt && r.status === 'APPROVED' && (
                            <Button size="sm" variant="secondary" onClick={() => doMentorSign(r)} loading={busy} disabled={busy}>Sign</Button>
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

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New progress report"
        size="md"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="brand" onClick={saveCreate} loading={busy}>Create</Button>
          </div>
        }
      >
        <ProgressFields form={form} field={field} formError={formError} />
      </Modal>

      {returnTarget && (
        <Modal
          open
          onClose={() => { setReturnTarget(null); setReturnReason(''); }}
          title="Return report for revision"
          size="sm"
          footer={
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => { setReturnTarget(null); setReturnReason(''); }} disabled={busy}>Cancel</Button>
              <Button variant="danger" onClick={doReturn} disabled={busy || !returnReason.trim()} loading={busy}>Return</Button>
            </div>
          }
        >
          <div className="space-y-3">
            <p className="text-sm text-slate-600">The report will go back to the student for revision.</p>
            <Textarea
              label="Return reason"
              required
              rows={3}
              value={returnReason}
              onChange={e => setReturnReason(e.target.value)}
              placeholder="Explain what needs to be revised…"
              hint="This reason is shared with the student."
            />
          </div>
        </Modal>
      )}

      {detailTarget && (
        <Modal
          open
          onClose={() => setDetailTarget(null)}
          title={`${TYPE_LABELS[detailTarget.reportType] || 'Progress report'}${detailTarget.monthNumber ? ` — month ${detailTarget.monthNumber}` : ''}`}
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
              <DetailBlock label="Period" value={`${formatDate(detailTarget.periodStartDate)} – ${formatDate(detailTarget.periodEndDate)}`} />
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Status</p>
                <div className="mt-1"><StatusBadge status={detailTarget.status} /></div>
              </div>
              <DetailBlock label="Submitted" value={detailTarget.submittedAt ? formatDate(detailTarget.submittedAt) : null} />
              <DetailBlock label="Mentor signed" value={detailTarget.mentorSignedAt ? formatDate(detailTarget.mentorSignedAt) : null} />
            </div>
            <DetailBlock label="Summary" value={detailTarget.summary} />
            <DetailBlock label="Achievements" value={detailTarget.achievements} />
            <DetailBlock label="Challenges" value={detailTarget.challenges} />
            <DetailBlock label="Learning outcomes" value={detailTarget.learningOutcomes} />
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

function ProgressFields({ form, field, formError }) {
  return (
    <div className="space-y-3">
      {formError && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{formError}</p>}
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
      <div className="grid gap-3 sm:grid-cols-2">
        <Input type="date" label="Period start" required value={form.periodStartDate || ''} onChange={field('periodStartDate')} />
        <Input type="date" label="Period end" required value={form.periodEndDate || ''} onChange={field('periodEndDate')} />
      </div>
      <Textarea label="Summary" required rows={3} value={form.summary || ''} onChange={field('summary')} placeholder="What did you do this month?" />
      <Textarea label="Achievements" rows={2} value={form.achievements || ''} onChange={field('achievements')} />
      <Textarea label="Challenges" rows={2} value={form.challenges || ''} onChange={field('challenges')} />
      <Textarea label="Learning outcomes" rows={2} value={form.learningOutcomes || ''} onChange={field('learningOutcomes')} />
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
