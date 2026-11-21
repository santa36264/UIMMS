import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { listAttendance, createAttendance, updateAttendance } from './api';
import { listPlacements } from '../placements/api';
import { listOwnPlacements } from '../companySupervisors/api';
import { listDepartments } from '../catalogs/api';
import { listOrganizations } from '../organizations/api';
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
import StatusBadge from '../../components/ui/StatusBadge';
import StatCard from '../../components/ui/StatCard';
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';
import { ATTENDANCE_STATUSES, humanizeStatus } from '../../constants';

const CAN_RECORD = ['COORDINATOR', 'HOD', 'COMPANY_SUPERVISOR', 'ACADEMIC_SUPERVISOR'];

export default function AttendancePage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const canRecord = user?.roles?.some((r) => CAN_RECORD.includes(r));
  const isCompanySupervisor = user?.roles?.includes('COMPANY_SUPERVISOR');

  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listAttendance(p),
    { defaultParams: { limit: 10 } }
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const [departments, setDepartments] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [placements, setPlacements] = useState([]);
  const [loadingFilters, setLoadingFilters] = useState(false);

  // These counts describe the current page only; the list summary below uses
  // meta.total for the full filtered result set.
  const stats = {
    total: data.length,
    present: data.filter((r) => r.status === 'PRESENT').length,
    absent: data.filter((r) => r.status === 'ABSENT').length,
    late: data.filter((r) => r.status === 'LATE').length,
    excused: data.filter((r) => r.status === 'EXCUSED').length,
  };

  const hasFilters = Boolean(
    params.studentName || params.status || params.dateFrom || params.dateTo ||
    params.departmentId || params.organizationId
  );

  useEffect(() => {
    if (user) loadFilterOptions();
  }, [user]);

  const loadFilterOptions = async () => {
    setLoadingFilters(true);
    try {
      const placementsPromise = isCompanySupervisor
        ? listOwnPlacements({ limit: 100 })
        : listPlacements({ limit: 100 });

      const [depts, orgs, placesRes] = await Promise.all([
        listDepartments({ limit: 100, isActive: true }),
        listOrganizations({ limit: 100, isActive: true }),
        placementsPromise,
      ]);

      // listDepartments resolves to an array; the other two list endpoints
      // resolve to bodies with `data`.
      const deptItems = Array.isArray(depts) ? depts : [];
      const orgItems = Array.isArray(orgs) ? orgs : (orgs?.data || []);
      const placeItems = Array.isArray(placesRes) ? placesRes : (placesRes?.data || []);

      setDepartments(deptItems);
      setOrganizations([...orgItems].sort((a, b) => (a.name || '').localeCompare(b.name || '')));
      setPlacements([...placeItems].sort((a, b) => {
        const nameA = `${a.student?.user?.firstName || ''} ${a.student?.user?.lastName || ''}`;
        const nameB = `${b.student?.user?.firstName || ''} ${b.student?.user?.lastName || ''}`;
        return nameA.localeCompare(nameB);
      }));
    } catch {
      toastError('Failed to load filter options');
    } finally {
      setLoadingFilters(false);
    }
  };

  const clearFilters = () => setFilter({
    studentName: undefined,
    status: undefined,
    dateFrom: undefined,
    dateTo: undefined,
    departmentId: undefined,
    organizationId: undefined,
  });

  const saveCreate = async () => {
    if (!form.placementId || !form.attendanceDate || !form.status) {
      setErr('Placement, date and status are required.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await createAttendance({
        placementId: form.placementId,
        attendanceDate: form.attendanceDate,
        status: form.status,
        notes: form.notes || undefined,
      });
      toastSuccess('Attendance recorded');
      setCreateOpen(false);
      setForm({});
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
      await updateAttendance(editTarget.id, {
        status: form.status,
        notes: form.notes || undefined,
      });
      toastSuccess('Attendance updated');
      setEditTarget(null);
      refresh();
    } catch (error) {
      setErr(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Attendance"
        subtitle={canRecord
          ? 'Record and review daily attendance by placement.'
          : 'Review daily attendance records by placement.'}
        actions={canRecord ? (
          <Button variant="brand" onClick={() => { setForm({}); setErr(''); setCreateOpen(true); }}>
            Record attendance
          </Button>
        ) : null}
      />

      {data.length > 0 && (
        <section aria-label="Attendance on this page" className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard label="Records" value={stats.total} accent="slate" hint="On this page" />
          <StatCard
            label="Present"
            value={stats.present}
            accent="green"
            hint={`${stats.total ? Math.round((stats.present / stats.total) * 100) : 0}% of this page`}
          />
          <StatCard
            label="Absent"
            value={stats.absent}
            accent="red"
            hint={`${stats.total ? Math.round((stats.absent / stats.total) * 100) : 0}% of this page`}
          />
          <StatCard
            label="Late"
            value={stats.late}
            accent="amber"
            hint={`${stats.total ? Math.round((stats.late / stats.total) * 100) : 0}% of this page`}
          />
          <StatCard
            label="Excused"
            value={stats.excused}
            accent="blue"
            hint={`${stats.total ? Math.round((stats.excused / stats.total) * 100) : 0}% of this page`}
          />
        </section>
      )}

      <Card className="mb-4">
        <CardHeader title="Filters" subtitle="Narrow records by student, status, date or placement context." />
        <CardBody className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            type="search"
            label="Student"
            placeholder="Name or student ID"
            className="w-full"
            value={params.studentName || ''}
            onChange={(e) => setFilter({ studentName: e.target.value || undefined })}
          />
          <Select
            label="Status"
            className="w-full"
            value={params.status || ''}
            onChange={(e) => setFilter({ status: e.target.value || undefined })}
          >
            <option value="">All statuses</option>
            {ATTENDANCE_STATUSES.map((s) => (
              <option key={s} value={s}>{humanizeStatus(s)}</option>
            ))}
          </Select>
          <Input
            type="date"
            label="From date"
            className="w-full"
            value={params.dateFrom || ''}
            onChange={(e) => setFilter({ dateFrom: e.target.value || undefined })}
          />
          <Input
            type="date"
            label="To date"
            className="w-full"
            value={params.dateTo || ''}
            onChange={(e) => setFilter({ dateTo: e.target.value || undefined })}
          />

          {(user?.roles?.includes('COORDINATOR') || user?.roles?.includes('HOD')) && (
            <>
              <Select
                label="Department"
                className="w-full"
                value={params.departmentId || ''}
                onChange={(e) => setFilter({ departmentId: e.target.value || undefined })}
                disabled={loadingFilters}
              >
                <option value="">All departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name} ({d.code})</option>
                ))}
              </Select>
              <Select
                label="Organization"
                className="w-full"
                value={params.organizationId || ''}
                onChange={(e) => setFilter({ organizationId: e.target.value || undefined })}
                disabled={loadingFilters}
              >
                <option value="">All organizations</option>
                {organizations.map((o) => (
                  <option key={o.id} value={o.id}>{o.name}</option>
                ))}
              </Select>
            </>
          )}

          {hasFilters && (
            <div className="flex items-end sm:col-span-2 lg:col-span-4">
              <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>
            </div>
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
          title="Attendance records"
          subtitle={loading
            ? 'Loading records…'
            : `${meta.total ?? data.length} attendance ${meta.total === 1 ? 'record' : 'records'} matching the current filters`}
        />
        <CardBody className="p-0 sm:p-0">
          {loading ? (
            <div className="px-5 py-4"><SkeletonRow rows={6} /></div>
          ) : data.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No attendance records"
                description={hasFilters ? 'No records match the current filters.' : 'No attendance has been recorded yet.'}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th scope="col" className="px-2 py-2 font-medium">Student</th>
                    <th scope="col" className="px-2 py-2 font-medium">Student ID</th>
                    <th scope="col" className="px-2 py-2 font-medium">Department</th>
                    <th scope="col" className="px-2 py-2 font-medium">Organization</th>
                    <th scope="col" className="px-2 py-2 font-medium">Date</th>
                    <th scope="col" className="px-2 py-2 font-medium">Status</th>
                    <th scope="col" className="px-2 py-2 font-medium">Notes</th>
                    <th scope="col" className="px-2 py-2 font-medium"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((r) => (
                    <tr key={r.id} className="transition hover:bg-brand-50/30">
                      <td className="px-2 py-2.5 font-medium text-slate-800">
                        {r.placement?.student?.user?.firstName} {r.placement?.student?.user?.lastName}
                      </td>
                      <td className="px-2 py-2.5 text-slate-600">{r.placement?.student?.studentId || '—'}</td>
                      <td className="px-2 py-2.5 text-slate-600">
                        <span className="block font-medium">{r.placement?.department?.name || '—'}</span>
                        <span className="block text-xs text-slate-400">{r.placement?.department?.code || ''}</span>
                      </td>
                      <td className="px-2 py-2.5 text-slate-600">
                        <span className="block">{r.placement?.organization?.name || '—'}</span>
                        {r.placement?.organization?.city && (
                          <span className="block text-xs text-slate-400">{r.placement?.organization?.city}</span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-slate-600">{formatDate(r.attendanceDate)}</td>
                      <td className="px-2 py-2.5"><StatusBadge status={r.status} /></td>
                      <td className="px-2 py-2.5 text-slate-600">
                        {r.notes ? (
                          <span className="block max-w-xs truncate" title={r.notes}>{r.notes}</span>
                        ) : '—'}
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => navigate(`/placements/${r.placementId}`)}
                            aria-label={`View placement for ${r.placement?.student?.user?.firstName || 'student'}`}
                          >
                            Placement
                          </Button>
                          {canRecord && (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setEditTarget(r);
                                setForm({ status: r.status, notes: r.notes || '' });
                                setErr('');
                              }}
                            >
                              Edit
                            </Button>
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
        title="Record attendance"
        size="md"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="brand" onClick={saveCreate} loading={busy}>Record attendance</Button>
          </div>
        }
      >
        {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{err}</p>}
        <div className="space-y-3">
          <Select
            label="Placement"
            required
            value={form.placementId || ''}
            onChange={(e) => setForm((f) => ({ ...f, placementId: e.target.value }))}
            disabled={loadingFilters}
            hint={isCompanySupervisor ? 'Your assigned placements are shown.' : undefined}
          >
            <option value="">{loadingFilters ? 'Loading placements…' : 'Select student placement'}</option>
            {placements.map((p) => (
              <option key={p.id} value={p.id}>
                {p.student?.user?.firstName} {p.student?.user?.lastName} — {p.organization?.name || 'Organization'}
              </option>
            ))}
          </Select>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              type="date"
              label="Date"
              required
              value={form.attendanceDate || ''}
              onChange={(e) => setForm((f) => ({ ...f, attendanceDate: e.target.value }))}
            />
            <Select
              label="Status"
              required
              value={form.status || ''}
              onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
            >
              <option value="">Select status</option>
              {ATTENDANCE_STATUSES.map((s) => <option key={s} value={s}>{humanizeStatus(s)}</option>)}
            </Select>
          </div>
          <Textarea label="Notes (optional)" rows={2} value={form.notes || ''} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
        </div>
      </Modal>

      {editTarget && (
        <Modal
          open
          onClose={() => setEditTarget(null)}
          title="Update attendance"
          size="sm"
          footer={
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditTarget(null)} disabled={busy}>Cancel</Button>
              <Button variant="brand" onClick={saveEdit} loading={busy}>Save changes</Button>
            </div>
          }
        >
          {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{err}</p>}
          <p className="mb-3 text-sm text-slate-500">
            {editTarget.placement?.student?.user?.firstName} {editTarget.placement?.student?.user?.lastName} · {formatDate(editTarget.attendanceDate)}
          </p>
          <div className="space-y-3">
            <Select
              label="Status"
              required
              value={form.status || ''}
              onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
            >
              <option value="">Select status</option>
              {ATTENDANCE_STATUSES.map((s) => <option key={s} value={s}>{humanizeStatus(s)}</option>)}
            </Select>
            <Textarea label="Notes" rows={2} value={form.notes || ''} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
          </div>
        </Modal>
      )}
    </div>
  );
}
