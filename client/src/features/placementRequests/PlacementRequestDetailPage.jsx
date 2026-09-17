import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  getPlacementRequest,
  submitPlacementRequest,
  cancelPlacementRequest,
  startReviewPlacementRequest,
  approvePlacementRequest,
  rejectPlacementRequest,
} from './api';
import { createPlacementFromRequest } from '../placements/api';
import PlacementRequestFormModal from './PlacementRequestFormModal';
import { useAuthStore } from '../../stores/authStore';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Textarea } from '../../components/ui/Form';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import StatusBadge from '../../components/ui/StatusBadge';
import { CenterSpinner } from '../../components/ui/Spinner';
import { ErrorState } from '../../components/ui/EmptyState';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

function Field({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="text-sm text-slate-800">{children || <span className="text-slate-400">—</span>}</dd>
    </div>
  );
}

export default function PlacementRequestDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const isStudent = user?.roles?.includes('STUDENT');
  const isManager = user?.roles?.some((r) => ['COORDINATOR', 'HOD'].includes(r));

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [reasonModal, setReasonModal] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState('');
  const [createPlacementModal, setCreatePlacementModal] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [expectedEndDate, setExpectedEndDate] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setData(await getPlacementRequest(id));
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

  const run = async (label, fn, successMsg) => {
    setBusy(label);
    try {
      await fn();
      toastSuccess(successMsg);
      if (label === 'cancel' || label === 'reject') {
        setReasonModal(false);
      }
      await load();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy('');
    }
  };

  if (loading) return <CenterSpinner message="Loading request…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return null;

  const status = data.status;
  const studentName = data.student?.user
    ? `${data.student.user.firstName} ${data.student.user.lastName}`
    : null;
  const studentNumber = data.student?.studentId || null;

  return (
    <div>
      <PageHeader
        backTo={() => navigate('/placement-requests')}
        title="Placement request"
        subtitle={
          isManager && studentName
            ? `${studentName}${studentNumber ? ` · ${studentNumber}` : ''}`
            : `Submitted ${data.submittedAt ? formatDateTime(data.submittedAt) : '—'}`
        }
        actions={
          <>
            {isStudent && ['DRAFT', 'SUBMITTED'].includes(status) && (
              <Button variant="secondary" onClick={() => setEditOpen(true)} disabled={!!busy}>
                Edit
              </Button>
            )}
            {isStudent && status === 'DRAFT' && (
              <Button onClick={() => run('submit', () => submitPlacementRequest(data.id), 'Request submitted for review')} loading={busy === 'submit'}>
                Submit
              </Button>
            )}
            {isManager && status === 'SUBMITTED' && (
              <Button onClick={() => run('review', () => startReviewPlacementRequest(data.id), 'Review started')} loading={busy === 'review'}>
                Start review
              </Button>
            )}
            {isManager && status === 'UNDER_REVIEW' && (
              <>
                <Button variant="danger" onClick={() => { setReason(''); setReasonModal(true); }} disabled={!!busy}>
                  Reject
                </Button>
                <Button variant="success" onClick={() => run('approve', () => approvePlacementRequest(data.id), 'Request approved')} loading={busy === 'approve'}>
                  Approve
                </Button>
              </>
            )}
            {isManager && status === 'APPROVED' && (
              <Button variant="primary" onClick={() => setCreatePlacementModal(true)} disabled={!!busy}>
                Create Placement
              </Button>
            )}
            {(isStudent || isManager) && ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW'].includes(status) && (
              <Button variant="secondary" onClick={() => setConfirm('cancel')} disabled={!!busy}>
                Cancel
              </Button>
            )}
          </>
        }
      />

      <div className="grid max-w-2xl gap-4">
        <Card>
          <CardHeader title="Request details" />
          <CardBody>
            <dl className="grid gap-3 sm:grid-cols-2">
              {isManager && studentName && (
                <Field label="Student">
                  <span className="font-medium">{studentName}</span>
                  {studentNumber && <span className="ml-2 text-xs text-slate-400">{studentNumber}</span>}
                </Field>
              )}
              <Field label="Organization">
                {data.organization?.name || '—'}
              </Field>
              <Field label="Department">
                {data.requestedDepartment?.name
                  ? `${data.requestedDepartment.name}${data.requestedDepartment.code ? ` (${data.requestedDepartment.code})` : ''}`
                  : data.student?.department?.name || '—'}
              </Field>
              <Field label="Academic year">
                {data.academicYear?.name || '—'}
              </Field>
              <Field label="Status">
                <StatusBadge status={data.status} />
              </Field>
              <Field label="Submitted at">
                {data.submittedAt ? formatDateTime(data.submittedAt) : '—'}
              </Field>
              <Field label="Reviewed at">
                {data.reviewedAt ? formatDateTime(data.reviewedAt) : '—'}
              </Field>
              {isManager && data.reviewedBy && (
                <Field label="Reviewed by">
                  {`${data.reviewedBy.firstName} ${data.reviewedBy.lastName}`}
                </Field>
              )}
              <Field label="Created at">
                {formatDateTime(data.createdAt)}
              </Field>
            </dl>
          </CardBody>
        </Card>

        {data.reason && (
          <Card>
            <CardHeader title="Reason" />
            <CardBody>
              <p className="whitespace-pre-wrap text-sm text-slate-700">{data.reason}</p>
            </CardBody>
          </Card>
        )}

        {data.rejectionReason && (
          <Card className="border-red-200">
            <CardHeader title="Rejection reason" />
            <CardBody>
              <p className="text-sm text-red-700">{data.rejectionReason}</p>
            </CardBody>
          </Card>
        )}
      </div>

      <PlacementRequestFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        existing={data}
        onSaved={() => { setEditOpen(false); load(); }}
      />

      <Modal
        open={reasonModal}
        onClose={() => setReasonModal(false)}
        title="Reject request"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setReasonModal(false)} disabled={!!busy}>Cancel</Button>
            <Button
              variant="danger"
              loading={busy === 'reject'}
              disabled={!reason.trim()}
              onClick={() => run('reject', () => rejectPlacementRequest(data.id, reason), 'Request rejected')}
            >
              Reject
            </Button>
          </div>
        }
      >
        <Textarea
          label="Rejection reason"
          required
          rows={3}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Required"
        />
      </Modal>

      <ConfirmDialog
        open={confirm === 'cancel'}
        onClose={() => setConfirm(null)}
        onConfirm={() => run('cancel', () => cancelPlacementRequest(data.id), 'Request cancelled')}
        title="Cancel placement request?"
        message="This action cannot be undone."
        loading={busy === 'cancel'}
      />

      <Modal
        open={createPlacementModal}
        onClose={() => setCreatePlacementModal(false)}
        title="Create Placement"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreatePlacementModal(false)} disabled={!!busy}>Cancel</Button>
            <Button
              variant="primary"
              loading={busy === 'createPlacement'}
              disabled={!startDate || !expectedEndDate}
              onClick={async () => {
                setBusy('createPlacement');
                try {
                  const placement = await createPlacementFromRequest({
                    placementRequestId: data.id,
                    startDate,
                    expectedEndDate,
                  });
                  toastSuccess('Placement created successfully');
                  setCreatePlacementModal(false);
                  navigate(`/placements/${placement.id}`);
                } catch (err) {
                  toastError(getErrorMessage(err));
                } finally {
                  setBusy('');
                }
              }}
            >
              Create
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Start date <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              Expected end date <span className="text-red-500">*</span>
            </label>
            <input
              type="date"
              required
              value={expectedEndDate}
              onChange={(e) => setExpectedEndDate(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
