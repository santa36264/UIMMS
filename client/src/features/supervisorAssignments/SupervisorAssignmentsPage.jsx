import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listAssignments, proposeAssignment, listEligibleSupervisors } from './api';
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
import { Input, Select, Textarea } from '../../components/ui/Form';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

export default function SupervisorAssignmentsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const isCoordinator = user?.roles?.includes('COORDINATOR');
  const isHod = user?.roles?.includes('HOD');

  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listAssignments(p),
    { defaultParams: { limit: 10 } }
  );

  const [proposeOpen, setProposeOpen] = useState(false);
  const [form, setForm] = useState({});
  const [supervisors, setSupervisors] = useState([]);
  const [placements, setPlacements] = useState([]);
  const [busy, setBusy] = useState(false);
  const [proposeErr, setProposeErr] = useState('');

  const openPropose = async () => {
    setForm({});
    setProposeErr('');
    setProposeOpen(true);
    try {
      const [supBody, plBody] = await Promise.all([
        listEligibleSupervisors({ limit: 100 }),
        listPlacements({ limit: 100 }),
      ]);
      setSupervisors(supBody.items || []);
      setPlacements((plBody.items || []).filter((p) => ['APPROVED', 'ACTIVE', 'LETTER_GENERATED', 'COMPANY_ACCEPTED'].includes(p.status)));
    } catch {
      setSupervisors([]);
      setPlacements([]);
    }
  };

  const propose = async () => {
    if (!form.placementId || !form.academicSupervisorId) {
      setProposeErr('Select both a placement and an academic supervisor.');
      return;
    }
    setBusy(true);
    setProposeErr('');
    try {
      const created = await proposeAssignment({
        placementId: form.placementId,
        academicSupervisorId: form.academicSupervisorId,
        notes: form.notes || undefined,
      });
      toastSuccess('Proposal sent to HOD');
      setProposeOpen(false);
      refresh();
      navigate(`/supervisor-assignments/${created.id}`);
    } catch (err) {
      setProposeErr(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Supervisor assignments"
        subtitle="Academic supervisor proposals and workload management."
        actions={
          isCoordinator || isHod ? (
            <Button onClick={openPropose}>Propose assignment</Button>
          ) : null
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select
          className="w-44"
          value={params.status || ''}
          onChange={(e) => setFilter({ status: e.target.value || undefined })}
        >
          <option value="">All statuses</option>
          <option value="PROPOSED">Proposed</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="CANCELLED">Cancelled</option>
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
            <EmptyState title="No assignments" description="No supervisor assignments match the current filters." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-2 py-2 font-medium">Student</th>
                    <th className="px-2 py-2 font-medium">Academic supervisor</th>
                    <th className="px-2 py-2 font-medium">Department</th>
                    <th className="px-2 py-2 font-medium">Proposed</th>
                    <th className="px-2 py-2 font-medium">Status</th>
                    <th className="px-2 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((a) => (
                    <tr
                      key={a.id}
                      className="cursor-pointer hover:bg-slate-50"
                      onClick={() => navigate(`/supervisor-assignments/${a.id}`)}
                    >
                      <td className="px-2 py-2.5">
                        <div className="font-medium text-slate-800">
                          {a.placement.student.user.firstName} {a.placement.student.user.lastName}
                        </div>
                        <div className="text-xs text-slate-400">{a.placement.student.studentId}</div>
                      </td>
                      <td className="px-2 py-2.5 text-slate-700">
                        {a.academicSupervisor.user.firstName} {a.academicSupervisor.user.lastName}
                      </td>
                      <td className="px-2 py-2.5 text-slate-600">{a.placement.department.name}</td>
                      <td className="px-2 py-2.5 text-slate-500">{formatDateTime(a.createdAt)}</td>
                      <td className="px-2 py-2.5"><StatusBadge status={a.status} /></td>
                      <td className="px-2 py-2.5 text-right text-xs text-indigo-600">Review</td>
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
        open={proposeOpen}
        onClose={() => setProposeOpen(false)}
        title="Propose academic supervisor"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setProposeOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={propose} loading={busy}>Propose</Button>
          </div>
        }
      >
        {proposeErr && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{proposeErr}</p>}
        <div className="space-y-3">
          <Select label="Placement" required value={form.placementId || ''} onChange={(e) => setForm((f) => ({ ...f, placementId: e.target.value }))}>
            <option value="">Select placement</option>
            {placements.map((p) => (
              <option key={p.id} value={p.id}>
                {p.student?.firstName} {p.student?.lastName} · {p.status}
              </option>
            ))}
          </Select>
          <Select label="Academic supervisor" required value={form.academicSupervisorId || ''} onChange={(e) => setForm((f) => ({ ...f, academicSupervisorId: e.target.value }))}>
            <option value="">Select supervisor</option>
            {supervisors.map((s) => (
              <option key={s.id} value={s.id}>
                {s.user.firstName} {s.user.lastName} · {s.user.email} · load {s.currentWorkload || 0}
              </option>
            ))}
          </Select>
          <Textarea label="Notes (optional)" rows={2} value={form.notes || ''} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
        </div>
      </Modal>
    </div>
  );
}