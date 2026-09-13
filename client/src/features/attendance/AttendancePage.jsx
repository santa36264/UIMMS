import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listAttendance, createAttendance, updateAttendance } from './api';
import { listPlacements } from '../placements/api';
import { listOwnPlacements } from '../companySupervisors/api';
import { listMyAssignments } from '../supervisorAssignments/api';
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

  const [placementOptions, setPlacementOptions] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!canRecord) return;
    const load = async () => {
      try {
        if (user?.roles?.includes('COMPANY_SUPERVISOR')) {
          const body = await listOwnPlacements({ limit: 100 });
          setPlacementOptions((body.items || []).map((p) => ({
            id: p.id,
            label: `${p.student?.user?.firstName} ${p.student?.user?.lastName} · ${p.organization?.name || ''}`,
          })));
        } else if (user?.roles?.includes('ACADEMIC_SUPERVISOR')) {
          const body = await listMyAssignments({ limit: 100 });
          setPlacementOptions((body.items || []).map((a) => ({
            id: a.placementId,
            label: `${a.placement?.student?.user?.firstName} ${a.placement?.student?.user?.lastName} · ${a.placement?.organization?.name || ''}`,
          })));
        } else {
          const body = await listPlacements({ limit: 100 });
          setPlacementOptions((body.items || []).map((p) => ({
            id: p.id,
            label: `${p.student?.user?.firstName} ${p.student?.user?.lastName} · ${p.organization?.name || ''}`,
          })));
        }
      } catch {
        setPlacementOptions([]);
      }
    };
    load();
  }, [canRecord, user]);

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

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select className="w-40" value={params.status || ''} onChange={(e) => setFilter({ status: e.target.value || undefined })}>
          <option value="">All statuses</option>
          {ATTENDANCE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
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
            <EmptyState title="No attendance records" description="No records match the current filters." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-2 py-2 font-medium">Date</th>
                    <th className="px-2 py-2 font-medium">Status</th>
                    <th className="px-2 py-2 font-medium">Notes</th>
                    <th className="px-2 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((r) => (
                    <tr key={r.id}>
                      <td className="px-2 py-2.5 font-medium text-slate-800">{formatDate(r.attendanceDate)}</td>
                      <td className="px-2 py-2.5"><StatusBadge status={r.status} /></td>
                      <td className="px-2 py-2.5 text-slate-600">{r.notes || '—'}</td>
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
          <Select label="Placement" required value={form.placementId || ''} onChange={(e) => setForm((f) => ({ ...f, placementId: e.target.value }))}>
            <option value="">Select placement</option>
            {placementOptions.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </Select>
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