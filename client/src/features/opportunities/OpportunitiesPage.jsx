import { useState } from 'react';
import { listOpportunities, createOpportunity, updateOpportunity } from './api';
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
import Badge from '../../components/ui/Badge';
import SearchBar from '../../components/ui/SearchBar';
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

const CAN_MANAGE = ['COORDINATOR', 'HOD', 'COMPANY_SUPERVISOR'];

const STATUS_OPTIONS = ['OPEN', 'CLOSED', 'CANCELLED'];

const STATUS_COLORS = {
  OPEN: 'bg-green-100 text-green-700',
  CLOSED: 'bg-slate-100 text-slate-600',
  CANCELLED: 'bg-red-100 text-red-600',
};

const EMPTY_FORM = {
  title: '',
  organizationId: '',
  description: '',
  availableSlots: '',
  startDate: '',
  endDate: '',
  applicationDeadline: '',
  status: 'OPEN',
};

export default function OpportunitiesPage() {
  const user = useAuthStore((s) => s.user);
  const canManage = user?.roles?.some((r) => CAN_MANAGE.includes(r));

  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listOpportunities(p),
    { defaultParams: { limit: 10 } }
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const field = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const openCreate = () => { setForm({ ...EMPTY_FORM }); setFormError(''); setCreateOpen(true); };
  const openEdit = (opp) => {
    setEditTarget(opp);
    setForm({
      title: opp.title || '',
      organizationId: opp.organizationId || '',
      description: opp.description || '',
      availableSlots: opp.availableSlots != null ? String(opp.availableSlots) : '',
      startDate: opp.startDate ? opp.startDate.slice(0, 10) : '',
      endDate: opp.endDate ? opp.endDate.slice(0, 10) : '',
      applicationDeadline: opp.applicationDeadline ? opp.applicationDeadline.slice(0, 10) : '',
      status: opp.status || 'OPEN',
    });
    setFormError('');
  };

  const buildPayload = () => ({
    title: form.title.trim(),
    organizationId: form.organizationId.trim() || undefined,
    description: form.description.trim() || undefined,
    availableSlots: form.availableSlots ? Number(form.availableSlots) : undefined,
    startDate: form.startDate || undefined,
    endDate: form.endDate || undefined,
    applicationDeadline: form.applicationDeadline || undefined,
    status: form.status,
  });

  const saveCreate = async () => {
    if (!form.title.trim()) { setFormError('Title is required.'); return; }
    setBusy(true);
    setFormError('');
    try {
      await createOpportunity(buildPayload());
      toastSuccess('Opportunity created');
      setCreateOpen(false);
      refresh();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async () => {
    if (!form.title.trim()) { setFormError('Title is required.'); return; }
    setBusy(true);
    setFormError('');
    try {
      await updateOpportunity(editTarget.id, buildPayload());
      toastSuccess('Opportunity updated');
      setEditTarget(null);
      refresh();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const FormBody = () => (
    <div className="space-y-3">
      {formError && (
        <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>
      )}
      <Input label="Title" required value={form.title} onChange={field('title')} placeholder="e.g. Software Development Internship" />
      <Input label="Organization ID" value={form.organizationId} onChange={field('organizationId')} placeholder="UUID of the host organization" />
      <Textarea label="Description" rows={3} value={form.description} onChange={field('description')} />
      <div className="grid grid-cols-2 gap-3">
        <Input label="Available slots" type="number" min={1} value={form.availableSlots} onChange={field('availableSlots')} />
        <Select label="Status" value={form.status} onChange={field('status')}>
          {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Input label="Start date" type="date" value={form.startDate} onChange={field('startDate')} />
        <Input label="End date" type="date" value={form.endDate} onChange={field('endDate')} />
      </div>
      <Input label="Application deadline" type="date" value={form.applicationDeadline} onChange={field('applicationDeadline')} />
    </div>
  );

  return (
    <div>
      <PageHeader
        title="Opportunities"
        subtitle="Published internship opportunities from organisations."
        actions={canManage ? <Button onClick={openCreate}>Add opportunity</Button> : null}
      />

      <div className="mb-4 flex flex-wrap gap-3">
        <SearchBar
          value={params.search || ''}
          onChange={(v) => setFilter({ search: v || undefined, page: 1 })}
          placeholder="Search by title…"
          className="w-56"
        />
        <Select className="w-36" value={params.status || ''} onChange={(e) => setFilter({ status: e.target.value || undefined, page: 1 })}>
          <option value="">All statuses</option>
          {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
      </div>

      {error && (
        <div className="mb-4">
          <ErrorState message={getErrorMessage(error)} onRetry={refresh} />
        </div>
      )}

      <Card>
        <CardBody>
          {loading ? (
            <SkeletonRow rows={5} />
          ) : data.length === 0 ? (
            <EmptyState
              title="No opportunities found"
              description={params.search ? 'Try a different search term.' : 'No internship opportunities have been published yet.'}
              action={canManage ? <Button onClick={openCreate}>Add opportunity</Button> : null}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-2 py-2 font-medium">Title</th>
                    <th className="px-2 py-2 font-medium">Organisation</th>
                    <th className="px-2 py-2 font-medium">Slots</th>
                    <th className="px-2 py-2 font-medium">Deadline</th>
                    <th className="px-2 py-2 font-medium">Status</th>
                    {canManage && <th className="px-2 py-2 font-medium" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((opp) => (
                    <tr key={opp.id} className="hover:bg-slate-50/60">
                      <td className="px-2 py-2.5 font-medium text-slate-800">{opp.title}</td>
                      <td className="px-2 py-2.5 text-slate-600">{opp.organization?.name || '—'}</td>
                      <td className="px-2 py-2.5 text-slate-600">{opp.availableSlots ?? '—'}</td>
                      <td className="px-2 py-2.5 text-slate-600">{opp.applicationDeadline ? formatDate(opp.applicationDeadline) : '—'}</td>
                      <td className="px-2 py-2.5">
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_COLORS[opp.status] || 'bg-slate-100 text-slate-600'}`}>
                          {opp.status}
                        </span>
                      </td>
                      {canManage && (
                        <td className="px-2 py-2.5 text-right">
                          <Button variant="secondary" size="sm" onClick={() => openEdit(opp)}>Edit</Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPageChange={setPage} />

      {/* Create modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add opportunity"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={saveCreate} loading={busy}>Create</Button>
          </div>
        }
      >
        <FormBody />
      </Modal>

      {/* Edit modal */}
      {editTarget && (
        <Modal
          open
          onClose={() => setEditTarget(null)}
          title="Edit opportunity"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditTarget(null)} disabled={busy}>Cancel</Button>
              <Button onClick={saveEdit} loading={busy}>Save</Button>
            </div>
          }
        >
          <FormBody />
        </Modal>
      )}
    </div>
  );
}
