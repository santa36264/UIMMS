import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listOrganizations, createOrganization } from './api';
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
import { ORGANIZATION_TYPES } from '../../constants';

export default function OrganizationsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const canManage = user?.roles?.some((r) => ['COORDINATOR', 'HOD'].includes(r));
  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listOrganizations(p),
    { defaultParams: { limit: 10 } }
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [createErr, setCreateErr] = useState('');

  const create = async () => {
    if (!form.name?.trim()) {
      setCreateErr('Name is required.');
      return;
    }
    setBusy(true);
    setCreateErr('');
    try {
      const payload = {
        name: form.name,
        ...(form.organizationType ? { organizationType: form.organizationType } : {}),
        ...(form.industry ? { industry: form.industry } : {}),
        ...(form.city ? { city: form.city } : {}),
        ...(form.country ? { country: form.country } : {}),
        ...(form.phone ? { phone: form.phone } : {}),
        ...(form.email ? { email: form.email } : {}),
        ...(form.website ? { website: form.website } : {}),
        ...(form.address ? { address: form.address } : {}),
        ...(form.description ? { description: form.description } : {}),
      };
      const created = await createOrganization(payload);
      toastSuccess('Organization created');
      setCreateOpen(false);
      setForm({});
      refresh();
      navigate(`/organizations/${created.id}`);
    } catch (err) {
      setCreateErr(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Organizations"
        subtitle="Partner companies, NGOs and government bodies hosting students."
        actions={canManage ? <Button onClick={() => { setForm({}); setCreateErr(''); setCreateOpen(true); }}>New organization</Button> : null}
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select
          className="w-44"
          value={params.organizationType || ''}
          onChange={(e) => setFilter({ organizationType: e.target.value || undefined })}
        >
          <option value="">All types</option>
          {ORGANIZATION_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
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
            <EmptyState title="No organizations" description="No organizations match the current filters." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-2 py-2 font-medium">Name</th>
                    <th className="px-2 py-2 font-medium">Type</th>
                    <th className="px-2 py-2 font-medium">City</th>
                    <th className="px-2 py-2 font-medium">Active</th>
                    <th className="px-2 py-2 font-medium">Created</th>
                    <th className="px-2 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((o) => (
                    <tr
                      key={o.id}
                      className="cursor-pointer hover:bg-slate-50"
                      onClick={() => navigate(`/organizations/${o.id}`)}
                    >
                      <td className="px-2 py-2.5 font-medium text-slate-800">{o.name}</td>
                      <td className="px-2 py-2.5 text-slate-600">{o.organizationType || '—'}</td>
                      <td className="px-2 py-2.5 text-slate-600">{o.city || '—'}</td>
                      <td className="px-2 py-2.5">
                        {o.isActive ? (
                          <StatusBadge status="ACTIVE" />
                        ) : (
                          <StatusBadge status="INACTIVE" />
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-slate-500">{formatDateTime(o.createdAt)}</td>
                      <td className="px-2 py-2.5 text-right text-xs text-indigo-600">View</td>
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
        title="New organization"
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={create} loading={busy}>Create</Button>
          </div>
        }
      >
        {createErr && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{createErr}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Name" required value={form.name || ''} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          <Select label="Type" value={form.organizationType || ''} onChange={(e) => setForm((f) => ({ ...f, organizationType: e.target.value }))}>
            <option value="">Select type</option>
            {ORGANIZATION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </Select>
          <Input label="Industry" value={form.industry || ''} onChange={(e) => setForm((f) => ({ ...f, industry: e.target.value }))} />
          <Input label="City" value={form.city || ''} onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))} />
          <Input label="Country" value={form.country || ''} onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))} />
          <Input label="Phone" value={form.phone || ''} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
          <Input label="Email" type="email" value={form.email || ''} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          <Input label="Website" value={form.website || ''} onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))} />
          <Textarea label="Address" rows={2} value={form.address || ''} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} className="sm:col-span-2" />
          <Textarea label="Description" rows={2} value={form.description || ''} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className="sm:col-span-2" />
        </div>
      </Modal>
    </div>
  );
}