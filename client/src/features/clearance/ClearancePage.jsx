import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getClearanceStatus, grantClearance, rejectClearance } from './api';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import StatusBadge from '../../components/ui/StatusBadge';
import { CenterSpinner } from '../../components/ui/Spinner';
import { ErrorState } from '../../components/ui/EmptyState';
import Modal from '../../components/ui/Modal';
import { Textarea } from '../../components/ui/Form';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';
import { useAuthStore } from '../../stores/authStore';

const TYPE_LABELS = { COMPANY: 'Company Clearance', DEPARTMENT: 'Department Clearance', UNIVERSITY: 'University Clearance' };
const TYPE_DESC   = {
  COMPANY:    'Confirmation from the host company that all obligations are met.',
  DEPARTMENT: 'Department head sign-off confirming internship requirements are satisfied.',
  UNIVERSITY: 'Coordinator/university confirmation that all university requirements are complete.',
};

export default function ClearancePage() {
  const { placementId } = useParams();
  const user = useAuthStore(s => s.user);
  const isCoordinator = user?.roles?.includes('COORDINATOR');
  const isHod         = user?.roles?.includes('HOD');
  const isCS          = user?.roles?.includes('COMPANY_SUPERVISOR');

  const [data, setData]     = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState('');
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy]     = useState(false);

  const load = async () => {
    setLoading(true); setError('');
    try { setData(await getClearanceStatus(placementId)); }
    catch (e) { setError(getErrorMessage(e)); }
    finally { setLoading(false); }
  };

  useEffect(() => { if (placementId) load(); }, [placementId]);

  const canGrant = (type) => {
    if (type === 'COMPANY')     return isCS || isCoordinator;
    if (type === 'DEPARTMENT')  return isHod || isCoordinator;
    if (type === 'UNIVERSITY')  return isCoordinator;
    return false;
  };

  const doGrant = async (type) => {
    setBusy(true);
    try {
      await grantClearance(placementId, type);
      toastSuccess(`${TYPE_LABELS[type]} granted`);
      load();
    } catch (e) { toastError(getErrorMessage(e)); }
    finally { setBusy(false); }
  };

  const doReject = async () => {
    if (!rejectReason.trim()) return;
    setBusy(true);
    try {
      await rejectClearance(placementId, rejectTarget, rejectReason);
      toastSuccess(`${TYPE_LABELS[rejectTarget]} rejected`);
      setRejectTarget(null); setRejectReason('');
      load();
    } catch (e) { toastError(getErrorMessage(e)); }
    finally { setBusy(false); }
  };

  if (loading) return <CenterSpinner message="Loading clearance status…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const records = data?.records ?? [];
  const allCleared = data?.allCleared ?? false;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Clearance"
        subtitle="Company, department and university sign-offs required to clear the internship for completion. Only authorized reviewers can grant or reject each type."
      />

      {allCleared && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          ✓ All clearances have been granted. The internship is cleared for completion.
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        {['COMPANY', 'DEPARTMENT', 'UNIVERSITY'].map(type => {
          const rec = records.find(r => r.clearanceType === type);
          const status = rec?.status ?? 'PENDING';
          return (
            <Card key={type}>
              <CardHeader
                title={TYPE_LABELS[type]}
                action={<StatusBadge status={status} />}
              />
              <CardBody className="space-y-3 text-sm">
                <p className="text-slate-500">{TYPE_DESC[type]}</p>
                {rec?.clearedBy && (
                  <p className="text-slate-600">
                    {status === 'CLEARED' ? 'Cleared by' : 'Reviewed by'}:{' '}
                    <span className="font-medium">{rec.clearedBy.firstName} {rec.clearedBy.lastName}</span>
                    {rec.clearedAt ? ` on ${formatDateTime(rec.clearedAt)}` : ''}
                  </p>
                )}
                {rec?.rejectionReason && (
                  <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800">
                    {rec.rejectionReason}
                  </p>
                )}
                {rec?.notes && <p className="text-slate-500 italic">{rec.notes}</p>}

                {canGrant(type) && status !== 'CLEARED' && (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => doGrant(type)} loading={busy}>Grant</Button>
                    <Button size="sm" variant="secondary" onClick={() => { setRejectTarget(type); setRejectReason(''); }}>Reject</Button>
                  </div>
                )}
              </CardBody>
            </Card>
          );
        })}
      </div>

      {rejectTarget && (
        <Modal
          open
          onClose={() => { setRejectTarget(null); setRejectReason(''); }}
          title={`Reject ${TYPE_LABELS[rejectTarget]}`}
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => { setRejectTarget(null); setRejectReason(''); }} disabled={busy}>Cancel</Button>
              <Button variant="danger" onClick={doReject} loading={busy} disabled={!rejectReason.trim()}>Reject</Button>
            </div>
          }
        >
          <Textarea
            label="Reason for rejection"
            required
            rows={3}
            value={rejectReason}
            onChange={e => setRejectReason(e.target.value)}
            placeholder="Explain why clearance cannot be granted…"
            hint="The student will see this reason when reviewing clearance status."
          />
        </Modal>
      )}
    </div>
  );
}
