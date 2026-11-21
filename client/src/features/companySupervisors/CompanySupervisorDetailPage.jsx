import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  getCompanySupervisor,
  updateCompanySupervisor,
  setCompanySupervisorStatus,
} from './api';
import { listOrganizations } from '../organizations/api';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Input, Select, Checkbox } from '../../components/ui/Form';
import { CenterSpinner } from '../../components/ui/Spinner';
import { ErrorState } from '../../components/ui/EmptyState';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

export default function CompanySupervisorDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [supervisor, setSupervisor] = useState(null);
  const [orgOptions, setOrgOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [toggleOpen, setToggleOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [s, orgs] = await Promise.all([
        getCompanySupervisor(id),
        listOrganizations({ limit: 100 }).catch(() => ({ data: [] })),
      ]);
      setSupervisor(s);
      setOrgOptions(orgs.data || []);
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

  if (loading) return <CenterSpinner message="Loading supervisor…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!supervisor) return null;

  const save = async () => {
    setBusy(true);
    try {
      await updateCompanySupervisor(supervisor.id, {
        jobTitle: form.jobTitle || undefined,
        organizationId: form.organizationId,
        isPrimary: Boolean(form.isPrimary),
      });
      toastSuccess('Supervisor updated');
      setEditOpen(false);
      await load();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async () => {
    setBusy(true);
    try {
      await setCompanySupervisorStatus(supervisor.id, !supervisor.isActive);
      toastSuccess(supervisor.isActive ? 'Supervisor deactivated' : 'Supervisor activated');
      setToggleOpen(false);
      await load();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        backTo={() => navigate('/company-supervisors')}
        title={`${supervisor.firstName} ${supervisor.lastName}`}
        subtitle={`${supervisor.email} · ${supervisor.organizationName} · supervisor profile and placement association`}
        actions={
          <>
            {supervisor.isActive ? <StatusBadge status="ACTIVE" /> : <StatusBadge status="INACTIVE" />}
            <Button variant="secondary" onClick={() => {
              setForm({
                organizationId: supervisor.organizationId,
                jobTitle: supervisor.jobTitle || '',
                isPrimary: supervisor.isPrimary,
              });
              setEditOpen(true);
            }}>
              Edit
            </Button>
            <Button
              variant={supervisor.isActive ? 'danger' : 'secondary'}
              onClick={() => setToggleOpen(true)}
            >
              {supervisor.isActive ? 'Deactivate' : 'Activate'}
            </Button>
          </>
        }
      />

      <Card>
        <CardHeader title="Profile" subtitle="Account, organization and primary contact details." />
        <CardBody>
          <dl className="grid gap-3 sm:grid-cols-2">
            {[
              ['Name', `${supervisor.firstName} ${supervisor.lastName}`],
              ['Email', supervisor.email],
              ['Organization', supervisor.organizationName],
              ['Job title', supervisor.jobTitle],
              ['Primary contact', supervisor.isPrimary ? 'Yes' : 'No'],
              ['Created', formatDateTime(supervisor.createdAt)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs font-medium text-slate-500">{label}</dt>
                <dd className="text-sm text-slate-800">{value || '—'}</dd>
              </div>
            ))}
          </dl>
        </CardBody>
      </Card>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit supervisor"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={save} loading={busy}>Save</Button>
          </div>
        }
      >
        <div className="space-y-3">
          <Select
            label="Organization"
            required
            value={form.organizationId || ''}
            onChange={(e) => setForm((f) => ({ ...f, organizationId: e.target.value }))}
            hint="Select the host organization this supervisor represents."
          >
            {orgOptions.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </Select>
          <Input
            label="Job title"
            value={form.jobTitle || ''}
            onChange={(e) => setForm((f) => ({ ...f, jobTitle: e.target.value }))}
            placeholder="e.g. HR Manager"
          />
          <Checkbox
            label="Primary contact"
            checked={form.isPrimary}
            onChange={(e) => setForm((f) => ({ ...f, isPrimary: e.target.checked }))}
            hint="Mark this supervisor as the main contact for the organization."
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={toggleOpen}
        onClose={() => setToggleOpen(false)}
        onConfirm={toggleStatus}
        loading={busy}
        title={supervisor.isActive ? 'Deactivate supervisor?' : 'Activate supervisor?'}
        message={
          supervisor.isActive
            ? 'The supervisor account will be disabled and they will no longer be able to sign in.'
            : 'The supervisor account will be re-enabled and they will be able to sign in again.'
        }
      />
    </div>
  );
}