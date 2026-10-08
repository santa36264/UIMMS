import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { listAttendance, createAttendance, updateAttendance } from './api';
import { listPlacements } from '../placements/api';
import { listOwnPlacements } from '../companySupervisors/api';
import { listDepartments } from '../catalogs/api';
import { listOrganizations } from '../organizations/api';
import { useAuthStore } from '../../stores/authStore';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody } from '../../components/ui/Card';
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
import { ATTENDANCE_STATUSES } from '../../constants';

const CAN_RECORD = ['COORDINATOR', 'HOD', 'COMPANY_SUPERVISOR', 'ACADEMIC_SUPERVISOR'];

export default function AttendancePage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const canRecord = user?.roles?.some((r) => CAN_RECORD.includes(r));

  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listAttendance(p),
    { defaultParams: { limit: 10 } }
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  // Load departments and organizations for dropdown filters
  const [departments, setDepartments] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [placements, setPlacements] = useState([]);
  const [loadingFilters, setLoadingFilters] = useState(false);

  // Calculate attendance statistics
  const stats = {
    total: data.length,
    present: data.filter(r => r.status === 'PRESENT').length,
    absent: data.filter(r => r.status === 'ABSENT').length,
    late: data.filter(r => r.status === 'LATE').length,
    excused: data.filter(r => r.status === 'EXCUSED').length,
  };

  // Load filter options on mount
  useEffect(() => {
    if (user) {
      loadFilterOptions();
    }
  }, [user]);

  const loadFilterOptions = async () => {
    setLoadingFilters(true);
    try {
      const placementsPromise = user?.roles?.includes('COMPANY_SUPERVISOR') 
        ? listOwnPlacements({ limit: 100 })
        : listPlacements({ limit: 100 });

      const [depts, orgs, placesRes] = await Promise.all([
        listDepartments({ limit: 100, isActive: true }),
        listOrganizations({ limit: 100, isActive: true }),
        placementsPromise,
      ]);
      
      console.log('📦 Raw API responses:');
      console.log('- Departments:', depts);
      console.log('- Organizations:', orgs);
      console.log('- Placements:', placesRes);
      
      // listDepartments (from catalogs/api) returns array directly after .then(body => body.data || [])
      // listOrganizations returns { success: true, data: [...], meta: {...} }
      // listPlacements returns { success: true, data: [...], meta: {...} }
      const deptItems = Array.isArray(depts) ? depts : [];
      const orgItems = Array.isArray(orgs) ? orgs : (orgs?.data || []);
      const placeItems = Array.isArray(placesRes) ? placesRes : (placesRes?.data || []);
      
      console.log('📋 Extracted items:');
      console.log('- Departments:', deptItems.length, 'items', deptItems);
      console.log('- Organizations:', orgItems.length, 'items', orgItems);
      console.log('- Placements:', placeItems.length, 'items', placeItems);
      
      // Sort organizations alphabetically (departments already sorted by API)
      const sortedOrgs = [...orgItems].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
      
      // Filter placements that can have attendance recorded
      // Allow: ACTIVE, COMPLETED, and other statuses (exclude only DRAFT, REJECTED, CANCELLED)
      const recordableStatuses = ['ACTIVE', 'COMPLETED', 'COMPANY_ACCEPTED', 'LETTER_GENERATED', 'APPROVED'];
      const recordablePlacements = placeItems.filter(p => {
        console.log('Placement status:', p.status, 'for placement', p.id);
        return p.status; // Accept all placements that have any status
      });
      
      console.log('All placement statuses:', placeItems.map(p => p.status));
      
      const sortedPlacements = [...recordablePlacements].sort((a, b) => {
        const nameA = `${a.student?.user?.firstName || ''} ${a.student?.user?.lastName || ''}`;
        const nameB = `${b.student?.user?.firstName || ''} ${b.student?.user?.lastName || ''}`;
        return nameA.localeCompare(nameB);
      });
      
      console.log('✅ Final sorted data:');
      console.log('- Departments:', deptItems.length);
      console.log('- Organizations:', sortedOrgs.length);
      console.log('- Placements (all statuses):', sortedPlacements.length, sortedPlacements);
      
      setDepartments(deptItems);
      setOrganizations(sortedOrgs);
      setPlacements(sortedPlacements);
    } catch (error) {
      console.error('❌ Failed to load filter options:', error);
      toastError('Failed to load filter options');
    } finally {
      setLoadingFilters(false);
    }
  };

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
        subtitle="Daily attendance records by placement."
        actions={canRecord ? <Button onClick={() => { setForm({}); setErr(''); setCreateOpen(true); }}>Record attendance</Button> : null}
      />

      {/* Statistics Cards */}
      {data.length > 0 && (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard
            label="Total Records"
            value={stats.total}
            variant="default"
          />
          <StatCard
            label="Present"
            value={stats.present}
            variant="success"
            subtitle={stats.total > 0 ? `${Math.round((stats.present / stats.total) * 100)}%` : '0%'}
          />
          <StatCard
            label="Absent"
            value={stats.absent}
            variant="danger"
            subtitle={stats.total > 0 ? `${Math.round((stats.absent / stats.total) * 100)}%` : '0%'}
          />
          <StatCard
            label="Late"
            value={stats.late}
            variant="warning"
            subtitle={stats.total > 0 ? `${Math.round((stats.late / stats.total) * 100)}%` : '0%'}
          />
          <StatCard
            label="Excused"
            value={stats.excused}
            variant="info"
            subtitle={stats.total > 0 ? `${Math.round((stats.excused / stats.total) * 100)}%` : '0%'}
          />
        </div>
      )}

      <div className="mb-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <Input
            type="text"
            placeholder="Search student name or ID..."
            className="w-64"
            value={params.studentName || ''}
            onChange={(e) => setFilter({ studentName: e.target.value || undefined })}
          />

          <Select className="w-40" value={params.status || ''} onChange={(e) => setFilter({ status: e.target.value || undefined })}>
            <option value="">All statuses</option>
            {ATTENDANCE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>

          <Input
            type="date"
            placeholder="From date"
            className="w-40"
            value={params.dateFrom || ''}
            onChange={(e) => setFilter({ dateFrom: e.target.value || undefined })}
          />

          <Input
            type="date"
            placeholder="To date"
            className="w-40"
            value={params.dateTo || ''}
            onChange={(e) => setFilter({ dateTo: e.target.value || undefined })}
          />
        </div>

        {(user?.roles?.includes('COORDINATOR') || user?.roles?.includes('HOD')) && (
          <div className="flex flex-wrap items-center gap-3">
            <Select 
              className="w-56" 
              value={params.departmentId || ''} 
              onChange={(e) => setFilter({ departmentId: e.target.value || undefined })}
              disabled={loadingFilters}
            >
              <option value="">All departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </Select>

            <Select 
              className="w-56" 
              value={params.organizationId || ''} 
              onChange={(e) => setFilter({ organizationId: e.target.value || undefined })}
              disabled={loadingFilters}
            >
              <option value="">All organizations</option>
              {organizations.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>

            {(params.studentName || params.status || params.dateFrom || params.dateTo || params.departmentId || params.organizationId) && (
              <Button 
                variant="secondary" 
                size="sm" 
                onClick={() => setFilter({ studentName: undefined, status: undefined, dateFrom: undefined, dateTo: undefined, departmentId: undefined, organizationId: undefined })}
              >
                Clear Filters
              </Button>
            )}
          </div>
        )}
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
            <EmptyState title="No attendance records" description="No records match the current filters." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-2 py-2 font-medium">Student</th>
                    <th className="px-2 py-2 font-medium">Student ID</th>
                    <th className="px-2 py-2 font-medium">Department</th>
                    <th className="px-2 py-2 font-medium">Organization</th>
                    <th className="px-2 py-2 font-medium">Date</th>
                    <th className="px-2 py-2 font-medium">Status</th>
                    <th className="px-2 py-2 font-medium">Notes</th>
                    <th className="px-2 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((r) => (
                    <tr key={r.id}>
                      <td className="px-2 py-2.5 font-medium text-slate-800">
                        {r.placement?.student?.user?.firstName} {r.placement?.student?.user?.lastName}
                      </td>
                      <td className="px-2 py-2.5 text-slate-600">
                        {r.placement?.student?.studentId || '—'}
                      </td>
                      <td className="px-2 py-2.5 text-slate-600">
                        <div className="flex flex-col">
                          <span className="font-medium">{r.placement?.department?.name || '—'}</span>
                          <span className="text-xs text-slate-400">{r.placement?.department?.code || ''}</span>
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-slate-600">
                        <div className="flex flex-col">
                          <span>{r.placement?.organization?.name || '—'}</span>
                          {r.placement?.organization?.city && (
                            <span className="text-xs text-slate-400">{r.placement?.organization?.city}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-slate-600">{formatDate(r.attendanceDate)}</td>
                      <td className="px-2 py-2.5"><StatusBadge status={r.status} /></td>
                      <td className="px-2 py-2.5 text-slate-600">
                        {r.notes ? (
                          <span className="max-w-xs truncate block" title={r.notes}>{r.notes}</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="flex justify-end gap-1">
                          <Button variant="secondary" size="sm" onClick={() => navigate(`/placements/${r.placementId}`)}>Placement</Button>
                          {canRecord && (
                            <Button variant="secondary" size="sm" onClick={() => {
                              setEditTarget(r);
                              setForm({ status: r.status, notes: r.notes || '' });
                              setErr('');
                            }}>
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
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={saveCreate} loading={busy}>Record</Button>
          </div>
        }
      >
        {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
        <div className="space-y-3">
          <Select 
            label="Placement" 
            required 
            value={form.placementId || ''} 
            onChange={(e) => setForm((f) => ({ ...f, placementId: e.target.value }))}
            disabled={loadingFilters}
          >
            <option value="">
              {loadingFilters ? 'Loading placements...' : 'Select student placement...'}
            </option>
            {placements.length === 0 && !loadingFilters && (
              <option value="" disabled>No active placements found</option>
            )}
            {placements.map((p) => (
              <option key={p.id} value={p.id}>
                {p.student?.user?.firstName} {p.student?.user?.lastName} - {p.organization?.name}
              </option>
            ))}
          </Select>
          {!loadingFilters && placements.length > 0 && (
            <p className="text-xs text-slate-500">{placements.length} placement(s) available</p>
          )}
          <Input type="date" label="Date" required value={form.attendanceDate || ''} onChange={(e) => setForm((f) => ({ ...f, attendanceDate: e.target.value }))} />
          <Select label="Status" required value={form.status || ''} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
            <option value="">Select status</option>
            {ATTENDANCE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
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
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditTarget(null)} disabled={busy}>Cancel</Button>
              <Button onClick={saveEdit} loading={busy}>Save</Button>
            </div>
          }
        >
          {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
          <div className="space-y-3">
            <Select label="Status" required value={form.status || ''} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}>
              <option value="">Select status</option>
              {ATTENDANCE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
            <Textarea label="Notes" rows={2} value={form.notes || ''} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
          </div>
        </Modal>
      )}
    </div>
  );
}