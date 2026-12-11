import { useCallback, useEffect, useState } from 'react';
import {
  listHodProfiles,
  createHodProfile,
  updateHodProfile,
  setHodProfileStatus,
  setUserRole,
} from './api';
import { listDepartments } from '../catalogs/api';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Input, Select } from '../../components/ui/Form';
import StatusBadge from '../../components/ui/StatusBadge';
import Badge from '../../components/ui/Badge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';
import ActivationEmailNotice from '../auth/ActivationEmailNotice';

async function loadDepartmentOptions() {
  // Load directly from the /departments catalog — shows ALL active departments
  // regardless of whether they have placements, supervisors, or sessions yet.
  const rows = await listDepartments({ isActive: true, limit: 200, sortBy: 'name', sortOrder: 'asc' });
  return (rows || []).filter((d) => d && d.name);
}

export default function HodProfilesPage() {
  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listHodProfiles(p),
    { defaultParams: { limit: 10 } }
  );

  const [departments, setDepartments] = useState([]);
  const [departmentLoading, setDepartmentLoading] = useState(false);
  const [departmentLoadError, setDepartmentLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [toggleTarget, setToggleTarget] = useState(null);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [asBusyId, setAsBusyId] = useState(null);
  const [actionErr, setActionErr] = useState('');
  const [activationEmailIssue, setActivationEmailIssue] = useState('');

  const reloadDepartments = useCallback(async () => {
    setDepartmentLoading(true);
    setDepartmentLoadError('');
    try {
      setDepartments(await loadDepartmentOptions());
    } catch (err) {
      setDepartmentLoadError(getErrorMessage(err));
    } finally {
      setDepartmentLoading(false);
    }
  }, []);

  useEffect(() => {
    reloadDepartments();
  }, [reloadDepartments]);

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
      const created = await createHodProfile({
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        departmentId: form.departmentId,
      });
      if (created.activationEmailSent) {
        toastSuccess('HOD profile created and activation email sent.');
        setActivationEmailIssue('');
      } else {
        setActivationEmailIssue(created.user?.email || form.email.trim());
        toastError('HOD profile created, but the activation email could not be sent.');
      }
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
    if (!form.departmentId) {
      setActionErr('Please select a department.');
      return;
    }
    if (!form.firstName?.trim() || !form.lastName?.trim() || !form.email?.trim()) {
      setActionErr('First name, last name and email are required.');
      return;
    }
    setBusy(true);
    setActionErr('');
    try {
      await updateHodProfile(editTarget.id, {
        departmentId: form.departmentId,
        firstName:    form.firstName.trim(),
        lastName:     form.lastName.trim(),
        email:        form.email.trim(),
      });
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

  const hasRole = (p, role) => (p.user?.roleAssignments || []).some((ra) => ra.role?.role === role);

  const toggleAsRole = async (p) => {
    const adding = !hasRole(p, 'ACADEMIC_SUPERVISOR');
    setAsBusyId(p.id);
    try {
      await setUserRole(p.user.id, 'ACADEMIC_SUPERVISOR', adding ? 'add' : 'remove');
      toastSuccess(adding ? 'Academic Supervisor role granted' : 'Academic Supervisor role removed');
      refresh();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setAsBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="HOD profiles"
        subtitle="Heads of department linked to departments. Use the role column to grant or remove the academic supervisor role where needed."
        actions={<Button onClick={() => { setForm({}); setActionErr(''); setCreateOpen(true); }}>New HOD</Button>}
      />

      <ActivationEmailNotice
        email={activationEmailIssue}
        accountType="HOD account"
        onSent={() => setActivationEmailIssue('')}
      />

      <div className="flex flex-wrap items-end gap-3">
        <Input
          type="search"
          aria-label="Search HOD profiles"
          placeholder="Search by name or email"
          className="w-full sm:w-64"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') applySearch(); }}
        />
        <Button variant="secondary" onClick={applySearch}>Search</Button>
        <Select
          aria-label="Filter by active status"
          className="w-full sm:w-44"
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
        <CardHeader
          title="HOD directory"
          subtitle={loading ? 'Loading HOD profiles…' : `${meta.total ?? data.length} HOD profile${(meta.total ?? data.length) === 1 ? '' : 's'} found`}
        />
        <CardBody>
          {loading ? (
            <SkeletonRow rows={6} />
          ) : data.length === 0 ? (
            <EmptyState title="No HOD profiles" description="No HOD profiles match the current filters." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">HOD profiles matching the current filters</caption>
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th scope="col" className="px-2 py-2 font-medium">Name</th>
                    <th scope="col" className="px-2 py-2 font-medium">Email</th>
                    <th scope="col" className="px-2 py-2 font-medium">Department</th>
                    <th scope="col" className="px-2 py-2 font-medium">Roles</th>
                    <th scope="col" className="px-2 py-2 font-medium">Active</th>
                    <th scope="col" className="px-2 py-2 font-medium">Created</th>
                    <th scope="col" className="px-2 py-2 font-medium"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((p) => (
                    <tr key={p.id}>
                      <td className="px-2 py-2.5 font-medium text-slate-800">{p.user.firstName} {p.user.lastName}</td>
                      <td className="px-2 py-2.5 text-slate-600">{p.user.email}</td>
                      <td className="px-2 py-2.5 text-slate-600">{p.department.name}</td>
                      <td className="px-2 py-2.5">
                        <div className="flex flex-wrap items-center gap-1">
                          <Badge tone="slate" size="sm">HOD</Badge>
                          {hasRole(p, 'ACADEMIC_SUPERVISOR') && (
                            <Badge tone="blue" size="sm">Academic supervisor</Badge>
                          )}
                          <Button
                            variant="secondary"
                            size="sm"
                            loading={asBusyId === p.id}
                            disabled={asBusyId !== null}
                            onClick={() => toggleAsRole(p)}
                          >
                            {hasRole(p, 'ACADEMIC_SUPERVISOR') ? 'Remove AS' : 'Grant AS'}
                          </Button>
                        </div>
                      </td>
                      <td className="px-2 py-2.5">{p.isActive ? <StatusBadge status="ACTIVE" /> : <StatusBadge status="INACTIVE" />}</td>
                      <td className="px-2 py-2.5 text-slate-500">{formatDateTime(p.createdAt)}</td>
                      <td className="px-2 py-2.5">
                        <div className="flex justify-end gap-1">
                          <Button variant="secondary" size="sm" onClick={() => {
                            setEditTarget(p);
                            setForm({
                              firstName:    p.user.firstName,
                              lastName:     p.user.lastName,
                              email:        p.user.email,
                              departmentId: p.department?.id || p.departmentId || '',
                            });
                            setActionErr('');
                          }}>Edit</Button>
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
        {actionErr && <p role="alert" className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionErr}</p>}
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="First name" required value={form.firstName || ''} onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))} />
            <Input label="Last name" required value={form.lastName || ''} onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))} />
          </div>
          <Input label="Email" type="email" required value={form.email || ''} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          <Select label="Department" required disabled={departmentLoading || departments.length === 0} value={form.departmentId || ''} onChange={(e) => setForm((f) => ({ ...f, departmentId: e.target.value }))}>
            <option value="">{departmentLoading ? 'Loading departments…' : 'Select department'}</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.code || 'no code'})</option>)}
          </Select>
          {departmentLoadError && (
            <div role="alert" className="flex items-center justify-between gap-3 text-sm text-red-700">
              <span>Could not load departments: {departmentLoadError}</span>
              <Button variant="secondary" size="sm" onClick={reloadDepartments} loading={departmentLoading}>Retry</Button>
            </div>
          )}
          {!departmentLoading && departments.length === 0 && !departmentLoadError && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1.5">
              No active departments found. Create departments first under Governance → Departments.
            </p>
          )}
          <p className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
            An activation email will be sent to the HOD. They will use its link to set their own password.
          </p>
        </div>
      </Modal>

      {editTarget && (
        <Modal
          open
          onClose={() => setEditTarget(null)}
          title={`Edit ${editTarget.user.firstName} ${editTarget.user.lastName}`}
          size="md"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditTarget(null)} disabled={busy}>Cancel</Button>
              <Button onClick={saveEdit} loading={busy}>Save changes</Button>
            </div>
          }
        >
          {actionErr && <p role="alert" className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionErr}</p>}
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="First name"
                required
                value={form.firstName || ''}
                onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))}
              />
              <Input
                label="Last name"
                required
                value={form.lastName || ''}
                onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))}
              />
            </div>
            <Input
              label="Email"
              type="email"
              required
              value={form.email || ''}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            />
            <Select
              label="Department"
              required
              value={form.departmentId || ''}
              onChange={(e) => setForm((f) => ({ ...f, departmentId: e.target.value }))}
            >
              <option value="">Select department</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code || 'no code'})
                </option>
              ))}
            </Select>
          </div>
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