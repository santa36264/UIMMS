import { useEffect, useState } from 'react';
import {
  listHodProfiles,
  createHodProfile,
  updateHodProfile,
  setHodProfileStatus,
} from './api';
import { listEligibleSupervisors } from '../supervisorAssignments/api';
import { listFinalResults } from '../finalResults/api';
import { listDefenseSessions } from '../defense/api';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Input, Select } from '../../components/ui/Form';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

async function loadDepartmentOptions() {
  const map = new Map();
  const add = (d) => { if (d && d.id) map.set(d.id, d); };
  try {
    const sup = await listEligibleSupervisors({ limit: 200 });
    (sup.items || []).forEach((s) => add(s.department));
  } catch { /* ignore */ }
  try {
    const fr = await listFinalResults({ limit: 200 });
    (fr.items || []).forEach((r) => add(r.placement?.department));
  } catch { /* ignore */ }
  try {
    const df = await listDefenseSessions({ limit: 200 });
    (df.items || []).forEach((d) => add(d.department));
  } catch { /* ignore */ }
  return [...map.values()].filter((d) => d && d.name).sort((a, b) => a.name.localeCompare(b.name));
}

export default function HodProfilesPage() {
  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listHodProfiles(p),
    { defaultParams: { limit: 10 } }
  );

  const [departments, setDepartments] = useState([]);
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [toggleTarget, setToggleTarget] = useState(null);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [actionErr, setActionErr] = useState('');

  useEffect(() => {
    loadDepartmentOptions().then(setDepartments);
  }, []);

  const applySearch = () => {
    setFilter({ search: search.trim() || undefined, page: 1 });
  };

  const create = async () => {
    if (!form.firstName?.trim() || !form.lastName?.trim() || !form.email?.trim() || !form.departmentId) {
      setActionErr('First name, last name, email and department are required.');
      return;
    }
    setBusy(true);
    setActionErr('');
    try {
      await createHodProfile({
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        departmentId: form.departmentId,
        temporaryPassword: form.temporaryPassword || undefined,
      });
      toastSuccess('HOD profile created');
      setCreateOpen(false);
      setForm({});
      refresh();
    } catch (err) {
      setActionErr(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async () => {
    setBusy(true);
    setActionErr('');
    try {
      await updateHodProfile(editTarget.id, { departmentId: form.departmentId });
      toastSuccess('HOD profile updated');
      setEditTarget(null);
      refresh();
    } catch (err) {
      setActionErr(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async () => {
    setBusy(true);
    setActionErr('');
    try {
      await setHodProfileStatus(toggleTarget.id, !toggleTarget.isActive);
      toastSuccess(toggleTarget.isActive ? 'HOD profile deactivated' : 'HOD profile activated');
      setToggleTarget(null);
      refresh();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="HOD profiles"
        subtitle="Heads of department linked to departments."
        actions={<Button onClick={() => { setForm({}); setActionErr(''); setCreateOpen(true); }}>New HOD</Button>}
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Input
          type="search"
          placeholder="Search by name or email"
          className="w-64"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') applySearch(); }}
        />
        <Button variant="secondary" onClick={applySearch}>Search</Button>
        <Select
          className="w-44"
          value={params.isActive === undefined ? '' : String(params.isActive)}
          onChange={(e) => setFilter({ isActive: e.target.value === '' ? undefined : e.target.value === 'true' })}
        >
          <option value="">All statuses</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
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
            <EmptyState title="No HOD profiles" description="No HOD profiles match the current filters." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-2 py-2 font-medium">Name</th>
                    <th className="px-2 py-2 font-medium">Email</th>
                    <th className="px-2 py-2 font-medium">Department</th>
                    <th className="px-2 py-2 font-medium">Active</th>
                    <th className="px-2 py-2 font-medium">Created</th>
                    <th className="px-2 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((p) => (
                    <tr key={p.id}>
                      <td className="px-2 py-2.5 font-medium text-slate-800">{p.user.firstName} {p.user.lastName}</td>
                      <td className="px-2 py-2.5 text-slate-600">{p.user.email}</td>
                      <td className="px-2 py-2.5 text-slate-600">{p.department.name}</td>
                      <td className="px-2 py-2.5">{p.isActive ? <StatusBadge status="ACTIVE" /> : <StatusBadge status="INACTIVE" />}</td>
                      <td className="px-2 py-2.5 text-slate-500">{formatDateTime(p.createdAt)}</td>
                      <td className="px-2 py-2.5">
                        <div className="flex justify-end gap-1">
                          <Button variant="secondary" size="sm" onClick={() => { setEditTarget(p); setForm({ departmentId: p.departmentId }); setActionErr(''); }}>Edit</Button>
                          <Button variant={p.isActive ? 'danger' : 'secondary'} size="sm" onClick={() => setToggleTarget(p)}>
                            {p.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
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
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New HOD"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={create} loading={busy}>Create</Button>
          </div>
        }
      >
        {actionErr && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionErr}</p>}
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="First name" required value={form.firstName || ''} onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))} />
            <Input label="Last name" required value={form.lastName || ''} onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))} />
          </div>
          <Input label="Email" type="email" required value={form.email || ''} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          <Select label="Department" required value={form.departmentId || ''} onChange={(e) => setForm((f) => ({ ...f, departmentId: e.target.value }))}>
            <option value="">Select department</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.code || 'no code'})</option>)}
          </Select>
          {departments.length === 0 && (
            <p className="text-xs text-slate-500">No departments discovered yet — departments appear here once placements, assignments or defense sessions exist.</p>
          )}
          <Input
            label="Temporary password (optional)"
            type="text"
            value={form.temporaryPassword || ''}
            onChange={(e) => setForm((f) => ({ ...f, temporaryPassword: e.target.value }))}
            hint="Required to create the account if account activation emails are not configured."
          />
        </div>
      </Modal>

      {editTarget && (
        <Modal
          open
          onClose={() => setEditTarget(null)}
          title={`Edit ${editTarget.user.firstName} ${editTarget.user.lastName}`}
          size="sm"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditTarget(null)} disabled={busy}>Cancel</Button>
              <Button onClick={saveEdit} loading={busy}>Save</Button>
            </div>
          }
        >
          {actionErr && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionErr}</p>}
          <Select label="Department" required value={form.departmentId || ''} onChange={(e) => setForm((f) => ({ ...f, departmentId: e.target.value }))}>
            <option value="">Select department</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.code || 'no code'})</option>)}
          </Select>
        </Modal>
      )}

      {toggleTarget && (
        <ConfirmDialog
          open
          onClose={() => setToggleTarget(null)}
          onConfirm={toggleStatus}
          loading={busy}
          title={toggleTarget.isActive ? 'Deactivate HOD?' : 'Activate HOD?'}
          message={toggleTarget.isActive
            ? 'This HOD will lose department scope until reactivated.'
            : 'This HOD will regain department scope.'}
        />
      )}
    </div>
  );
}