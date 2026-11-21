import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  getAssignment,
  approveAssignment,
  rejectAssignment,
  adjustAssignment,
  reassignAssignment,
  listEligibleSupervisors,
} from './api';
import { useAuthStore } from '../../stores/authStore';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Select, Textarea } from '../../components/ui/Form';
import { CenterSpinner } from '../../components/ui/Spinner';
import { ErrorState } from '../../components/ui/EmptyState';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

export default function SupervisorAssignmentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const isCoordinator = user?.roles?.includes('COORDINATOR');
  const isHod = user?.roles?.includes('HOD');

  const [assignment, setAssignment] = useState(null);
  const [supervisors, setSupervisors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [action, setAction] = useState(''); // 'approve' | 'reject' | 'adjust' | 'reassign'
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const a = await getAssignment(id);
      setAssignment(a);
      try {
        const body = await listEligibleSupervisors({ limit: 100 });
        setSupervisors(body.data || []);
      } catch {
        setSupervisors([]);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading) return <CenterSpinner message="Loading assignment…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!assignment) return null;

  const run = async () => {
    setBusy(true);
    try {
      if (action === 'approve') {
        await approveAssignment(assignment.id);
        toastSuccess('Assignment approved');
      } else if (action === 'reject') {
        await rejectAssignment(assignment.id, form.reason);
        toastSuccess('Assignment rejected');
      } else if (action === 'adjust') {
        await adjustAssignment(assignment.id, form.academicSupervisorId, form.reason);
        toastSuccess('Adjustment proposed — pending review by the other party');
      } else if (action === 'reassign') {
        await reassignAssignment(assignment.id, { academicSupervisorId: form.academicSupervisorId, notes: form.notes });
        toastSuccess('Reassignment proposed');
      }
      setAction('');
      setForm({});
      await load();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  // Review authority is the COUNTERPARTY: the proposer can never approve,
  // reject or adjust their own proposal (enforced server-side too).
  const isProposer = assignment.assignedByUserId === user?.id;
  const canReview = (isCoordinator || isHod) && !isProposer && assignment.status === 'PROPOSED';
  const canReassign = (isCoordinator || isHod) && ['APPROVED'].includes(assignment.status);
  const awaitingOtherParty = (isCoordinator || isHod) && isProposer && assignment.status === 'PROPOSED';

  return (
    <div className="space-y-4">
      <PageHeader
        backTo={() => navigate('/supervisor-assignments')}
        title="Supervisor assignment"
        subtitle={`${assignment.placement.student.user.firstName} ${assignment.placement.student.user.lastName} · ${assignment.placement.organization.name} · review the proposal and available actions`}
        actions={<StatusBadge status={assignment.status} />}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Assignment details" subtitle="Placement context and approval record." />
          <CardBody>
            <dl className="grid gap-3 sm:grid-cols-2">
              {[
                ['Student', `${assignment.placement.student.user.firstName} ${assignment.placement.student.user.lastName}`],
                ['Student ID', assignment.placement.student.studentId],
                ['Program', assignment.placement.student.programName || '—'],
                ['Placement status', assignment.placement.status],
                ['Organization', assignment.placement.organization.name],
                ['Department', assignment.placement.department.name],
                ['Academic year', assignment.placement.academicYear.name],
                ['Proposed by', assignment.assignedBy ? `${assignment.assignedBy.firstName} ${assignment.assignedBy.lastName}` : '—'],
                ['Approved by', assignment.approvedBy ? `${assignment.approvedBy.firstName} ${assignment.approvedBy.lastName}` : '—'],
                ['Proposed at', formatDateTime(assignment.createdAt)],
                ['Approved at', assignment.approvedAt ? formatDateTime(assignment.approvedAt) : '—'],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs font-medium text-slate-500">{label}</dt>
                  <dd className="text-sm text-slate-800">{value || '—'}</dd>
                </div>
              ))}
            </dl>
            {assignment.notes && (
              <div className="mt-4 sm:col-span-2">
                <p className="text-xs font-medium text-slate-500">Notes</p>
                <p className="mt-1 whitespace-pre-wrap rounded-md bg-slate-50 px-3 py-2 text-sm text-slate-700">{assignment.notes}</p>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Actions" subtitle="Only the counterparty can review a proposed assignment." />
          <CardBody>
            {canReview && (
              <div className="space-y-2">
                <Button className="w-full" onClick={() => { setAction('approve'); setForm({}); }}>Approve</Button>
                <Button variant="secondary" className="w-full" onClick={() => { setAction('adjust'); setForm({}); }}>Adjust supervisor</Button>
                <Button variant="danger" className="w-full" onClick={() => { setAction('reject'); setForm({}); }}>Reject</Button>
              </div>
            )}
            {canReassign && (
              <Button variant="secondary" className="w-full" onClick={() => { setAction('reassign'); setForm({}); }}>
                Propose reassignment
              </Button>
            )}
            {awaitingOtherParty && (
              <p className="text-sm text-slate-500">
                You proposed this assignment, so it must be reviewed by the other party. It stays
                pending until then.
              </p>
            )}
            {!canReview && !canReassign && !awaitingOtherParty && (
              <p className="text-sm text-slate-500">No actions available for this assignment in its current state.</p>
            )}
          </CardBody>
        </Card>
      </div>

      {(action === 'approve') && (
        <ConfirmDialog
          open
          onClose={() => setAction('')}
          onConfirm={run}
          loading={busy}
          title="Approve assignment?"
          message="This will make the proposed supervisor the active academic supervisor for this placement."
        />
      )}

      {action === 'reject' && (
        <Modal
          open
          onClose={() => setAction('')}
          title="Reject assignment proposal"
          size="sm"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setAction('')} disabled={busy}>Cancel</Button>
              <Button variant="danger" onClick={run} disabled={busy || !form.reason?.trim()} loading={busy}>Reject</Button>
            </div>
          }
        >
          <Textarea
            label="Reason (required)"
            required
            rows={3}
            value={form.reason || ''}
            onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
            hint="Explain why the proposed supervisor is not suitable."
          />
        </Modal>
      )}

      {action === 'adjust' && (
        <Modal
          open
          onClose={() => setAction('')}
          title="Adjust supervisor"
          size="sm"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setAction('')} disabled={busy}>Cancel</Button>
              <Button onClick={run} disabled={busy || !form.academicSupervisorId} loading={busy}>Adjust</Button>
            </div>
          }
        >
          <div className="space-y-3">
            <Select label="New supervisor" required value={form.academicSupervisorId || ''} onChange={(e) => setForm((f) => ({ ...f, academicSupervisorId: e.target.value }))}>
              <option value="">Select supervisor</option>
              {supervisors.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.user.firstName} {s.user.lastName} · load {s.currentWorkload || 0}
                </option>
              ))}
            </Select>
            <Textarea
              label="Reason (optional)"
              rows={2}
              value={form.reason || ''}
              onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
              placeholder="Explain the proposed change."
            />
          </div>
        </Modal>
      )}

      {action === 'reassign' && (
        <Modal
          open
          onClose={() => setAction('')}
          title="Propose reassignment"
          size="sm"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setAction('')} disabled={busy}>Cancel</Button>
              <Button onClick={run} disabled={busy || !form.academicSupervisorId} loading={busy}>Propose</Button>
            </div>
          }
        >
          <div className="space-y-3">
            <Select label="New supervisor" required value={form.academicSupervisorId || ''} onChange={(e) => setForm((f) => ({ ...f, academicSupervisorId: e.target.value }))}>
              <option value="">Select supervisor</option>
              {supervisors.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.user.firstName} {s.user.lastName} · load {s.currentWorkload || 0}
                </option>
              ))}
            </Select>
            <Textarea label="Notes (optional)" rows={2} value={form.notes || ''} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
          </div>
        </Modal>
      )}
    </div>
  );
}