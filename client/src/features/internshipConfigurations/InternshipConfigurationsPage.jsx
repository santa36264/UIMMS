import { useState } from 'react';
import { listInternshipConfigs, createInternshipConfig, updateInternshipConfig } from './api';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Form';
import Badge from '../../components/ui/Badge';
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

const FREQ_OPTIONS = ['DAILY', 'WEEKLY', 'MONTHLY', 'MILESTONE', 'ALL'];
const EMPTY = { name: '', reportingFrequency: 'WEEKLY', requiredReportTypes: 'DAILY,WEEKLY', isActive: true, effectiveFrom: '', effectiveTo: '' };

export default function InternshipConfigurationsPage() {
  const { data, meta, loading, error, setPage, refresh } = usePagedList(
    p => listInternshipConfigs(p), { defaultParams: { limit: 10 } }
  );
  const [open, setOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const field = k => e => setForm(f => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const openCreate = () => { setEditTarget(null); setForm({ ...EMPTY }); setFormError(''); setOpen(true); };
  const openEdit   = c  => {
    setEditTarget(c);
    setForm({ name: c.name, reportingFrequency: c.reportingFrequency, requiredReportTypes: c.requiredReportTypes, isActive: c.isActive, effectiveFrom: c.effectiveFrom?.slice(0,10) ?? '', effectiveTo: c.effectiveTo?.slice(0,10) ?? '' });
    setFormError('');
    setOpen(true);
  };

  const save = async () => {
    if (!form.name.trim() || !form.effectiveFrom) { setFormError('Name and effective-from date are required.'); return; }
    setBusy(true); setFormError('');
    try {
      const payload = {
        name: form.name.trim(),
        reportingFrequency: form.reportingFrequency,
        requiredReportTypes: form.requiredReportTypes,
        isActive: Boolean(form.isActive),
        effectiveFrom: form.effectiveFrom,
        effectiveTo: form.effectiveTo || undefined,
      };
      if (editTarget) await updateInternshipConfig(editTarget.id, payload);
      else            await createInternshipConfig(payload);
      toastSuccess(editTarget ? 'Configuration updated' : 'Configuration created');
      setOpen(false);
      refresh();
    } catch (e) { setFormError(getErrorMessage(e)); }
    finally { setBusy(false); }
  };

  return (
    <div>
      <PageHeader
        title="Internship Configurations"
        subtitle="Configure reporting requirements and programme rules per department or academic year."
        actions={<Button onClick={openCreate}>New configuration</Button>}
      />

      {error && <div className="mb-4"><ErrorState message={getErrorMessage(error)} onRetry={refresh} /></div>}

      <Card>
        <CardBody>
          {loading ? <SkeletonRow rows={5} /> :
           data.length === 0 ? (
            <EmptyState
              title="No configurations"
              description="Create a configuration to define internship programme rules."
              action={<Button onClick={openCreate}>Create configuration</Button>}
            />
           ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] uppercase tracking-wide text-slate-400">
                    <th className="px-2 py-2">Name</th>
                    <th className="px-2 py-2">Department</th>
                    <th className="px-2 py-2">Year</th>
                    <th className="px-2 py-2">Reporting</th>
                    <th className="px-2 py-2">Effective</th>
                    <th className="px-2 py-2">Status</th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map(c => (
                    <tr key={c.id} className="hover:bg-slate-50/60">
                      <td className="px-2 py-2.5 font-medium">{c.name}</td>
                      <td className="px-2 py-2.5 text-slate-600">{c.department?.name ?? 'All'}</td>
                      <td className="px-2 py-2.5 text-slate-600">{c.academicYear?.name ?? 'All'}</td>
                      <td className="px-2 py-2.5 text-slate-600">{c.reportingFrequency}</td>
                      <td className="px-2 py-2.5 text-slate-500">{formatDate(c.effectiveFrom)}{c.effectiveTo ? ` → ${formatDate(c.effectiveTo)}` : ''}</td>
                      <td className="px-2 py-2.5">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${c.isActive ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-600'}`}>
                          {c.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <Button size="sm" variant="secondary" onClick={() => openEdit(c)}>Edit</Button>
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
        open={open}
        onClose={() => setOpen(false)}
        title={editTarget ? 'Edit configuration' : 'New configuration'}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={save} loading={busy}>Save</Button>
          </div>
        }
      >
        <div className="space-y-3">
          {formError && <p className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
          <Input label="Name" required value={form.name} onChange={field('name')} placeholder="e.g. IT 2025/2026 45-day internship" />
          <Select label="Reporting frequency" value={form.reportingFrequency} onChange={field('reportingFrequency')}>
            {FREQ_OPTIONS.map(f => <option key={f} value={f}>{f}</option>)}
          </Select>
          <Input label="Required report types (comma-separated)" value={form.requiredReportTypes} onChange={field('requiredReportTypes')} placeholder="DAILY,WEEKLY,MONTHLY" />
          <div className="grid grid-cols-2 gap-3">
            <Input type="date" label="Effective from" required value={form.effectiveFrom} onChange={field('effectiveFrom')} />
            <Input type="date" label="Effective to (optional)" value={form.effectiveTo} onChange={field('effectiveTo')} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!form.isActive} onChange={field('isActive')} className="rounded" />
            Active
          </label>
        </div>
      </Modal>
    </div>
  );
}
