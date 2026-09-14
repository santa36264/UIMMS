import { useEffect, useMemo, useState } from 'react';
import {
  listGradeConfigurations,
  getCurrentGradeConfiguration,
  createGradeConfiguration,
  updateGradeConfiguration,
} from './api';
import usePagedList from '../../hooks/usePagedList';
import PageHeader from '../../components/ui/PageHeader';
import Card, { CardBody } from '../../components/ui/Card';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import Badge from '../../components/ui/Badge';
import { Input, Checkbox } from '../../components/ui/Form';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

const toDatetimeLocal = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const toIso = (local) => {
  if (!local) return undefined;
  return new Date(local).toISOString();
};

const EMPTY_FORM = {
  name: '',
  companyWeight: '',
  academicWeight: '',
  defenseWeight: '',
  minimumPassScore: '',
  effectiveFrom: '',
  effectiveTo: '',
  isActive: true,
};

/**
 * Grade configuration management (Master Fixation C4).
 * COORDINATOR / HOD only (backend enforces GRADE_CONFIG_MANAGE).
 * No academic weights are invented here — they are user-entered and the
 * server rejects any combination that is not a valid 0..1 sum-to-1 set.
 */
export default function GradeConfigurationsPage() {
  const { data, meta, loading, error, params, refresh, setPage, setFilter } = usePagedList(
    (p) => listGradeConfigurations(p),
    { defaultParams: { limit: 10, sortBy: 'createdAt', sortOrder: 'desc' } }
  );

  const [activeConfig, setActiveConfig] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (error) return;
    getCurrentGradeConfiguration().then(setActiveConfig).catch(() => setActiveConfig(null));
  }, [error, refresh, data]);

  const weightSum = useMemo(() => {
    const w = Number(form.companyWeight) || 0;
    const a = Number(form.academicWeight) || 0;
    const d = Number(form.defenseWeight) || 0;
    return Math.round((w + a + d) * 100000) / 100000;
  }, [form.companyWeight, form.academicWeight, form.defenseWeight]);

  const weightValid = Math.abs(weightSum - 1) < 1e-9;

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (config) => {
    setEditing(config);
    setForm({
      name: config.name,
      companyWeight: String(config.companyWeight),
      academicWeight: String(config.academicWeight),
      defenseWeight: String(config.defenseWeight),
      minimumPassScore: config.minimumPassScore != null ? String(config.minimumPassScore) : '',
      effectiveFrom: toDatetimeLocal(config.effectiveFrom),
      effectiveTo: toDatetimeLocal(config.effectiveTo),
      isActive: config.isActive,
    });
    setFormError('');
    setModalOpen(true);
  };

  const activate = async (config) => {
    try {
      await updateGradeConfiguration(config.id, { isActive: true });
      toastSuccess(`${config.name} is now active`);
      refresh();
    } catch (err) {
      toastError(getErrorMessage(err));
    }
  };

  const submit = async () => {
    if (!form.name.trim()) {
      setFormError('Name is required.');
      return;
    }
    if (!weightValid) {
      setFormError('Company + academic + defense weights must sum to 1.0.');
      return;
    }
    setBusy(true);
    setFormError('');
    try {
      const payload = {
        name: form.name.trim(),
        companyWeight: Number(form.companyWeight),
        academicWeight: Number(form.academicWeight),
        defenseWeight: Number(form.defenseWeight),
        minimumPassScore: form.minimumPassScore !== '' ? Number(form.minimumPassScore) : undefined,
        isActive: form.isActive,
        effectiveFrom: toIso(form.effectiveFrom),
        effectiveTo: toIso(form.effectiveTo),
      };
      if (editing) {
        await updateGradeConfiguration(editing.id, payload);
        toastSuccess('Grade configuration updated');
      } else {
        await createGradeConfiguration(payload);
        toastSuccess('Grade configuration created');
      }
      setModalOpen(false);
      refresh();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return <ErrorState message={getErrorMessage(error)} onRetry={refresh} />;
  }

  return (
    <div>
      <PageHeader
        title="Grade configurations"
        subtitle="Weights used when aggregating final results. Exactly one can be active."
        actions={<Button onClick={openCreate}>New configuration</Button>}
      />

      {activeConfig && (
        <Card className="mb-4">
          <CardBody className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <Badge tone="green">ACTIVE</Badge>
              <div>
                <p className="text-sm font-semibold text-slate-800">{activeConfig.name}</p>
                <p className="text-xs text-slate-500">
                  Company {activeConfig.companyWeight} · Academic {activeConfig.academicWeight} · Defense {activeConfig.defenseWeight} · Min pass {activeConfig.minimumPassScore}
                </p>
              </div>
            </div>
            <p className="text-xs text-slate-400">Effective {formatDateTime(activeConfig.effectiveFrom)}</p>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardBody>
          {loading ? (
            <SkeletonRow rows={6} />
          ) : data.length === 0 ? (
            <EmptyState
              title="No grade configurations yet"
              description="Create one to configure final-result weights and the pass threshold."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-2 py-2 font-medium">
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 hover:text-indigo-700"
                        onClick={() => {
                          const next = params.sortBy === 'name' && params.sortOrder === 'asc' ? 'desc' : 'asc';
                          setFilter({ sortBy: 'name', sortOrder: next });
                        }}
                      >
                        Name {params.sortBy === 'name' ? (params.sortOrder === 'asc' ? '▲' : '▼') : '↕'}
                      </button>
                    </th>
                    <th className="px-2 py-2 font-medium">Company</th>
                    <th className="px-2 py-2 font-medium">Academic</th>
                    <th className="px-2 py-2 font-medium">Defense</th>
                    <th className="px-2 py-2 font-medium">Min pass</th>
                    <th className="px-2 py-2 font-medium">Status</th>
                    <th className="px-2 py-2 font-medium">Effective from</th>
                    <th className="px-2 py-2 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-2 py-2.5 font-medium text-slate-800">{c.name}</td>
                      <td className="px-2 py-2.5 text-slate-600">{c.companyWeight}</td>
                      <td className="px-2 py-2.5 text-slate-600">{c.academicWeight}</td>
                      <td className="px-2 py-2.5 text-slate-600">{c.defenseWeight}</td>
                      <td className="px-2 py-2.5 text-slate-600">{c.minimumPassScore}</td>
                      <td className="px-2 py-2.5">{c.isActive ? <Badge tone="green">ACTIVE</Badge> : <Badge tone="slate">INACTIVE</Badge>}</td>
                      <td className="px-2 py-2.5 text-slate-600">{formatDateTime(c.effectiveFrom)}</td>
                      <td className="px-2 py-2.5 text-right">
                        <div className="flex justify-end gap-1.5">
                          {!c.isActive && (
                            <Button variant="ghost" size="sm" onClick={() => activate(c)}>Activate</Button>
                          )}
                          <Button variant="secondary" size="sm" onClick={() => openEdit(c)}>Edit</Button>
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
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit grade configuration' : 'New grade configuration'}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={submit} loading={busy}>{editing ? 'Save changes' : 'Create'}</Button>
          </div>
        }
      >
        {formError && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</p>}
        <div className="space-y-3">
          <Input label="Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. 2026 grading configuration" />
          <div className="grid gap-3 sm:grid-cols-3">
            <Input label="Company weight" required value={form.companyWeight} onChange={(e) => setForm({ ...form, companyWeight: e.target.value })} placeholder="0.4" inputMode="decimal" />
            <Input label="Academic weight" required value={form.academicWeight} onChange={(e) => setForm({ ...form, academicWeight: e.target.value })} placeholder="0.3" inputMode="decimal" />
            <Input label="Defense weight" required value={form.defenseWeight} onChange={(e) => setForm({ ...form, defenseWeight: e.target.value })} placeholder="0.3" inputMode="decimal" />
          </div>
          <p className={`text-xs ${weightValid ? 'text-emerald-600' : 'text-red-600'}`}>
            Weights sum to {weightSum} {weightValid ? '(valid)' : '(must be exactly 1.0)'}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Minimum pass score" value={form.minimumPassScore} onChange={(e) => setForm({ ...form, minimumPassScore: e.target.value })} placeholder="60" inputMode="decimal" hint="Defaults to 60 if left blank." />
            <div className="flex items-end pb-1">
              <Checkbox label="Activate immediately" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Effective from" required type="datetime-local" value={form.effectiveFrom} onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })} />
            <Input label="Effective to" type="datetime-local" value={form.effectiveTo} onChange={(e) => setForm({ ...form, effectiveTo: e.target.value })} hint="Optional." />
          </div>
        </div>
      </Modal>
    </div>
  );
}