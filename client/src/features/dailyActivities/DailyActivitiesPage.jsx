import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { listActivities, approveActivity, returnActivity } from './api';
import { useAuthStore } from '../../stores/authStore';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import StatusBadge from '../../components/ui/StatusBadge';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Select, Textarea } from '../../components/ui/Form';
import { capitalize } from '../../constants';
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

// Mirrors the DailyActivityStatus enum. Note there is no RETURNED state:
// the server "returns" an activity by moving it back to DRAFT.
const STATUS_OPTIONS = ['DRAFT', 'SUBMITTED', 'REVIEWED', 'APPROVED', 'REJECTED'];

// Roles the server authorises for approve/return (academic supervisor is read-only).
const REVIEW_ROLES = ['COMPANY_SUPERVISOR', 'COORDINATOR', 'HOD'];
const REVIEWABLE_STATUSES = ['SUBMITTED', 'REVIEWED'];

/**
 * Read-only daily activity logbook for supervisors/managers, scoped server-side
 * by organization (company supervisor), approved assignments (academic
 * supervisor) or department (HOD). Layout mirrors the weekly and monthly
 * report pages: filter row, table, paginated, with the full entry in a
 * View dialog.
 */
export default function DailyActivitiesPage() {
  const user = useAuthStore((s) => s.user);
  const [searchParams] = useSearchParams();

  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listActivities(p),
    { defaultParams: { limit: 10 } }
  );

  // Honour a status from the URL so dashboard/notification cards can deep-link
  // into a pre-filtered list.
  useEffect(() => {
    const status = searchParams.get('status');
    if (status) setFilter({ status });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [detailTarget, setDetailTarget] = useState(null);
  const [returnTarget, setReturnTarget] = useState(null);
  const [returnReason, setReturnReason] = useState('');
  const [busy, setBusy] = useState(false);

  const canReview = user?.roles?.some((r) => REVIEW_ROLES.includes(r));
  const isCompanySupervisor = user?.roles?.includes('COMPANY_SUPERVISOR');
  const isAcademicSupervisor = user?.roles?.includes('ACADEMIC_SUPERVISOR');

  const title = isCompanySupervisor
    ? 'Student Daily Activities'
    : isAcademicSupervisor
    ? 'Daily Activities - My Students'
    : 'Daily Activities';

  const subtitle = isCompanySupervisor
    ? "View daily activity logs from your organization's students."
    : isAcademicSupervisor
    ? 'View daily activity logs from students you supervise.'
    : 'View daily activity logs from students.';

  const hasFilters = Boolean(params.status || params.weekNumber);

  const doApprove = async (activity) => {
    setBusy(true);
    try {
      await approveActivity(activity.id);
      toastSuccess('Activity approved');
      setDetailTarget((cur) => (cur?.id === activity.id ? null : cur));
      refresh();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const doReturn = async () => {
    if (!returnReason.trim()) return;
    setBusy(true);
    try {
      await returnActivity(returnTarget.id, returnReason);
      toastSuccess('Activity returned for revision');
      setReturnTarget(null);
      setReturnReason('');
      setDetailTarget((cur) => (cur?.id === returnTarget.id ? null : cur));
      refresh();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title={title} subtitle={subtitle} />

      <Card className="mb-4">
        <CardBody className="grid gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end">
          <Select
            label="Status"
            className="w-full sm:w-44"
            value={params.status || ''}
            onChange={(e) => setFilter({ status: e.target.value || undefined })}
          >
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>{capitalize(s)}</option>
            ))}
          </Select>
          <Select
            label="Week"
            className="w-full sm:w-36"
            value={params.weekNumber || ''}
            onChange={(e) => setFilter({ weekNumber: e.target.value || undefined })}
          >
            <option value="">All weeks</option>
            {[...Array(16)].map((_, i) => (
              <option key={i + 1} value={i + 1}>Week {i + 1}</option>
            ))}
          </Select>
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              className="self-end"
              onClick={() => setFilter({ status: undefined, weekNumber: undefined })}
            >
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
          title="Activity log"
          subtitle={loading ? 'Loading activities…' : `${meta.total ?? data.length} activity ${meta.total === 1 ? 'entry' : 'entries'} matching the current filters`}
          action={
            canReview ? (
              <Badge tone="blue">Review access</Badge>
            ) : (
              <Badge tone="slate">Read only</Badge>
            )
          }
        />
        <CardBody className="p-0 sm:p-0">
          {loading ? (
            <div className="px-5 py-4"><SkeletonRow rows={6} /></div>
          ) : data.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No daily activities"
                description={hasFilters ? 'No daily activity logs match the current filters. Try clearing them.' : 'No daily activity logs have been recorded yet.'}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[10px] uppercase tracking-wide text-slate-500">
                    <th scope="col" className="px-3 py-2 font-semibold">Student</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Organization</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Date</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Week</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Status</th>
                    <th scope="col" className="px-3 py-2 font-semibold">Submitted</th>
                    <th scope="col" className="px-3 py-2 text-right font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.map((a) => {
                    const student = a.placement?.student?.user;
                    const studentName = student ? `${student.firstName} ${student.lastName}` : '—';
                    const returnNote = a.returnReason || a.rejectionReason;
                    return (
                      <tr key={a.id} className="hover:bg-brand-50/40">
                        <td className="px-3 py-2.5 font-medium text-slate-800">
                          {studentName}
                          {a.placement?.student?.studentId && (
                            <span className="ml-1 text-xs font-normal text-slate-400">
                              {a.placement.student.studentId}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-slate-600">{a.placement?.organization?.name || '—'}</td>
                        <td className="px-3 py-2.5 text-slate-600">{formatDate(a.activityDate)}</td>
                        <td className="px-3 py-2.5 text-slate-600">{a.weekNumber ?? '—'}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge status={a.status} />
                            {canReview && REVIEWABLE_STATUSES.includes(a.status) && (
                              <Badge tone="amber">Review required</Badge>
                            )}
                          </div>
                          {returnNote && (
                            <p className="mt-1 max-w-xs text-xs text-amber-700" title={returnNote}>
                              Returned: {returnNote}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-slate-500">
                          {a.submittedAt ? formatDate(a.submittedAt) : '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap justify-end gap-1">
                            <Button size="sm" variant="secondary" onClick={() => setDetailTarget(a)} aria-label={`View activity from ${formatDate(a.activityDate)} for ${studentName}`}>View</Button>
                            {canReview && REVIEWABLE_STATUSES.includes(a.status) && (
                              <>
                                <Button size="sm" variant="brand" onClick={() => doApprove(a)} loading={busy} disabled={busy}>Approve</Button>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => { setReturnTarget(a); setReturnReason(''); }}
                                  disabled={busy}
                                >
                                  Return
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPageChange={setPage} />

      {detailTarget && (
        <Modal
          open
          onClose={() => setDetailTarget(null)}
          title={`Daily activity — ${formatDate(detailTarget.activityDate)}`}
          size="lg"
          footer={
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setDetailTarget(null)}>Close</Button>
              {canReview && REVIEWABLE_STATUSES.includes(detailTarget.status) && (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => { setReturnTarget(detailTarget); setReturnReason(''); }}
                    disabled={busy}
                  >
                    Return
                  </Button>
                  <Button variant="brand" onClick={() => doApprove(detailTarget)} loading={busy} disabled={busy}>Approve</Button>
                </>
              )}
            </div>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <DetailBlock label="Student" value={
                detailTarget.placement?.student?.user
                  ? `${detailTarget.placement.student.user.firstName} ${detailTarget.placement.student.user.lastName}${detailTarget.placement.student.studentId ? ` (${detailTarget.placement.student.studentId})` : ''}`
                  : null
              } />
              <DetailBlock label="Organization" value={detailTarget.placement?.organization?.name} />
              <DetailBlock label="Date" value={formatDate(detailTarget.activityDate)} />
              <DetailBlock label="Week" value={detailTarget.weekNumber == null ? null : String(detailTarget.weekNumber)} />
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Status</p>
                <div className="mt-1"><StatusBadge status={detailTarget.status} /></div>
              </div>
              <DetailBlock label="Submitted" value={detailTarget.submittedAt ? formatDate(detailTarget.submittedAt) : null} />
            </div>
            {(detailTarget.returnReason || detailTarget.rejectionReason) && (
              <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">Return reason</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-amber-900">{detailTarget.returnReason || detailTarget.rejectionReason}</p>
              </div>
            )}
            <DetailBlock label="Activities performed" value={detailTarget.activities} />
            <DetailBlock label="Skills & competencies" value={detailTarget.skillsCompetencies} />
            <DetailBlock label="Challenges" value={detailTarget.challenges} />
            <DetailBlock label="Student reflection" value={detailTarget.studentReflection} />
          </div>
        </Modal>
      )}

      {returnTarget && (
        <Modal
          open
          onClose={() => { setReturnTarget(null); setReturnReason(''); }}
          title="Return activity for revision"
          size="sm"
          footer={
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => { setReturnTarget(null); setReturnReason(''); }} disabled={busy}>Cancel</Button>
              <Button variant="danger" onClick={doReturn} disabled={busy || !returnReason.trim()} loading={busy}>Return</Button>
            </div>
          }
        >
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              The entry will move back to draft so the student can revise it. Give a clear reason.
            </p>
            <Textarea
              label="Return reason"
              required
              rows={3}
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="Explain what needs to be revised…"
              hint="This reason is shown to the student."
              error={!returnReason.trim() ? 'A return reason is required.' : undefined}
            />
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
      <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
        {value?.trim() || <span className="text-slate-400">Not provided</span>}
      </p>
    </div>
  );
}
