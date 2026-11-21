import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listAssignments, proposeAssignment, listEligibleSupervisors } from './api';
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
import { Select, Textarea } from '../../components/ui/Form';
import SearchablePicker from '../../components/ui/SearchablePicker';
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
  const [busy, setBusy] = useState(false);
  const [proposeErr, setProposeErr] = useState('');

  const openPropose = () => {
    setForm({});
    setProposeErr('');
    setProposeOpen(true);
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
    <div className="space-y-4">
      <PageHeader
        title="Supervisor assignments"
        subtitle="Academic supervisor proposals and workload management. Open a proposal to review or manage its status."
        actions={
          // Both roles may propose. A HOD is restricted server-side to their own
          // department (student AND adviser); the coordinator signs off so the
          // reviewer is never the proposer.
          isCoordinator || isHod ? (
            <Button onClick={openPropose}>Propose assignment</Button>
          ) : null
        }
      />

      {isHod && (
        <p className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          You can propose academic supervisors for your own department&apos;s students, pairing them
          with advisers from your department. The coordinator reviews the proposal — you approve
          proposals raised by the coordinator.
        </p>
      )}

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
        <CardHeader
          title="Assignment register"
          subtitle={loading ? 'Loading assignments…' : `${meta.total ?? data.length} assignment${(meta.total ?? data.length) === 1 ? '' : 's'} found`}
        />
        <CardBody>
          {loading ? (
            <SkeletonRow rows={6} />
          ) : data.length === 0 ? (
            <EmptyState title="No assignments" description="No supervisor assignments match the current filters." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Academic supervisor assignments matching the current filters</caption>
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th scope="col" className="px-2 py-2 font-medium">Student</th>
                    <th scope="col" className="px-2 py-2 font-medium">Academic supervisor</th>
                    <th scope="col" className="px-2 py-2 font-medium">Department</th>
                    <th scope="col" className="px-2 py-2 font-medium">Proposed</th>
                    <th scope="col" className="px-2 py-2 font-medium">Status</th>
                    <th scope="col" className="px-2 py-2 font-medium"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((a) => (
                    <tr
                      key={a.id}
                      tabIndex={0}
                      className="cursor-pointer hover:bg-slate-50 focus:outline-none focus-visible:bg-indigo-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
                      onClick={() => navigate(`/supervisor-assignments/${a.id}`)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          navigate(`/supervisor-assignments/${a.id}`);
                        }
                      }}
                      aria-label={`Review assignment for ${a.placement.student.user.firstName} ${a.placement.student.user.lastName}`}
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
          <SearchablePicker
            label="Placement"
            name="propose-placement"
            value={form.placementId || ''}
            onChange={(id) => setForm((f) => ({ ...f, placementId: id }))}
            fetcher={(p) => listPlacements(p)}
            baseParams={{ statuses: 'APPROVED,ACTIVE,LETTER_GENERATED,COMPANY_ACCEPTED' }}
            getLabel={(pl) =>
              `${pl.student?.user?.firstName} ${pl.student?.user?.lastName} · ${pl.status || ''}`
            }
            placeholder="Search student or organization…"
          />
          <SearchablePicker
            label="Academic supervisor"
            name="propose-supervisor"
            value={form.academicSupervisorId || ''}
            onChange={(id) => setForm((f) => ({ ...f, academicSupervisorId: id }))}
            fetcher={(p) => listEligibleSupervisors(p)}
            getLabel={(s) =>
              `${s.user.firstName} ${s.user.lastName} · ${s.user.email} · load ${s.currentWorkload || 0}`
            }
            placeholder="Search supervisor…"
          />
          <Textarea label="Notes (optional)" rows={2} value={form.notes || ''} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
        </div>
      </Modal>
    </div>
  );
}