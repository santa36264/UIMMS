import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { listActivities, approveActivity, returnActivity } from './api';
import { useAuthStore } from '../../stores/authStore';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import StatusBadge from '../../components/ui/StatusBadge';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Select, Textarea } from '../../components/ui/Form';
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

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select
          className="w-40"
          value={params.status || ''}
          onChange={(e) => setFilter({ status: e.target.value || undefined })}
        >
          <option value="">All statuses</option>
          {STATUS_OPTIONS.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </Select>
        <Select
          className="w-32"
          value={params.weekNumber || ''}
          onChange={(e) => setFilter({ weekNumber: e.target.value || undefined })}
        >
          <option value="">All weeks</option>
          {[...Array(16)].map((_, i) => (
            <option key={i + 1} value={i + 1}>Week {i + 1}</option>
          ))}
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
            <EmptyState
              title="No daily activities"
              description="No daily activity logs match the current filters."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] uppercase tracking-wide text-slate-400">
                    <th className="px-2 py-2">Student</th>
                    <th className="px-2 py-2">Organization</th>
                    <th className="px-2 py-2">Date</th>
                    <th className="px-2 py-2">Week</th>
                    <th className="px-2 py-2">Status</th>
                    <th className="px-2 py-2">Submitted</th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/60">
                      <td className="px-2 py-2.5 font-medium">
                        {a.placement?.student?.user
                          ? `${a.placement.student.user.firstName} ${a.placement.student.user.lastName}`
                          : '—'}
                        {a.placement?.student?.studentId && (
                          <span className="ml-1 text-xs font-normal text-slate-400">
                            {a.placement.student.studentId}
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-slate-600">{a.placement?.organization?.name || '—'}</td>
                      <td className="px-2 py-2.5 text-slate-600">{formatDate(a.activityDate)}</td>
                      <td className="px-2 py-2.5 text-slate-600">{a.weekNumber ?? '—'}</td>
                      <td className="px-2 py-2.5"><StatusBadge status={a.status} /></td>
                      <td className="px-2 py-2.5 text-slate-500">
                        {a.submittedAt ? formatDate(a.submittedAt) : '—'}
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="flex justify-end flex-wrap gap-1">
                          <Button size="sm" variant="secondary" onClick={() => setDetailTarget(a)}>View</Button>
                          {canReview && REVIEWABLE_STATUSES.includes(a.status) && (
                            <>
                              <Button size="sm" onClick={() => doApprove(a)} loading={busy}>Approve</Button>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => { setReturnTarget(a); setReturnReason(''); }}
                              >
                                Return
                              </Button>
                            </>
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

      {detailTarget && (
        <Modal
          open
          onClose={() => setDetailTarget(null)}
          title={`Daily activity — ${formatDate(detailTarget.activityDate)}`}
          size="lg"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDetailTarget(null)}>Close</Button>
              {canReview && REVIEWABLE_STATUSES.includes(detailTarget.status) && (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => { setReturnTarget(detailTarget); setReturnReason(''); }}
                  >
                    Return
                  </Button>
                  <Button onClick={() => doApprove(detailTarget)} loading={busy}>Approve</Button>
                </>
              )}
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
                    : '—'}
                  {detailTarget.placement?.student?.studentId
                    ? ` (${detailTarget.placement.student.studentId})`
                    : ''}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Organization</p>
                <p className="text-sm text-slate-700">{detailTarget.placement?.organization?.name || '—'}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Date</p>
                <p className="text-sm text-slate-700">{formatDate(detailTarget.activityDate)}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Week</p>
                <p className="text-sm text-slate-700">{detailTarget.weekNumber ?? '—'}</p>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Status</p>
                <div className="mt-1"><StatusBadge status={detailTarget.status} /></div>
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Submitted</p>
                <p className="text-sm text-slate-700">
                  {detailTarget.submittedAt ? formatDate(detailTarget.submittedAt) : '—'}
                </p>
              </div>
            </div>
            <DetailBlock label="Activities performed" value={detailTarget.activities} />
            <DetailBlock label="Skills & competencies" value={detailTarget.skillsCompetencies} />
            <DetailBlock label="Challenges" value={detailTarget.challenges} />
            <DetailBlock label="Student reflection" value={detailTarget.studentReflection} />
          </div>
        </Modal>
      )}

      {returnTarget && (
        <ConfirmDialog
          open
          title="Return activity for revision"
          message={<Textarea label="Return reason" required rows={3} value={returnReason} onChange={(e) => setReturnReason(e.target.value)} placeholder="Explain what needs to be revised…" />}
          confirmLabel="Return"
          onConfirm={doReturn}
          onClose={() => { setReturnTarget(null); setReturnReason(''); }}
          loading={busy}
        />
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
