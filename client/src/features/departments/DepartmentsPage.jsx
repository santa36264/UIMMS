import { useState } from 'react';
import {
  listDepartments,
  createDepartment,
  updateDepartment,
  setDepartmentStatus,
  deleteDepartment,
} from './api';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { Input } from '../../components/ui/Form';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

export default function DepartmentsPage() {
  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listDepartments(p),
    { defaultParams: { limit: 10 } }
  );

  const [search, setSearch] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [toggleTarget, setToggleTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [actionErr, setActionErr] = useState('');

  const applySearch = () => {
    setFilter({ search: search.trim() || undefined, page: 1 });
  };

  const create = async () => {
    if (!form.name?.trim() || !form.code?.trim()) {
      setActionErr('Department name and code are required.');
      return;
    }
    setBusy(true);
    setActionErr('');
    try {
      await createDepartment({
        name: form.name.trim(),
        code: form.code.trim().toUpperCase(),
        description: form.description?.trim() || undefined,
      });
      toastSuccess('Department created');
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
      const payload = {};
      if (form.name?.trim() && form.name.trim() !== editTarget.name) payload.name = form.name.trim();
      if (form.code?.trim() && form.code.trim().toUpperCase() !== editTarget.code) payload.code = form.code.trim().toUpperCase();
      payload.description = form.description ?? null;
      await updateDepartment(editTarget.id, payload);
      toastSuccess('Department updated');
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
      await setDepartmentStatus(toggleTarget.id, !toggleTarget.isActive);
      toastSuccess(toggleTarget.isActive ? 'Department deactivated' : 'Department activated');
      setToggleTarget(null);
      refresh();
    } catch (err) {
      toastError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    setBusy(true);
    try {
      await deleteDepartment(deleteTarget.id);
      toastSuccess(`Department "${deleteTarget.name}" deleted permanently`);
      setDeleteTarget(null);
      refresh();
    } catch (err) {
      // Server returns 409 with a clear message when linked data exists
      toastError(getErrorMessage(err));
      setDeleteTarget(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Departments"
        subtitle="Manage the departments used across placements, supervisors and HOD profiles. Deletion is only available when a department has no linked records."
        actions={<Button onClick={() => { setForm({}); setActionErr(''); setCreateOpen(true); }}>New department</Button>}
      />

      <div className="flex flex-wrap items-end gap-3">
        <Input
          type="search"
          aria-label="Search departments"
          placeholder="Search by name or code"
          className="w-full sm:w-64"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') applySearch(); }}
        />
        <Button variant="secondary" onClick={applySearch}>Search</Button>
      </div>

      {error && (
        <div className="mb-4">
          <ErrorState message={getErrorMessage(error)} onRetry={() => refresh()} />
        </div>
      )}

      <Card>
        <CardHeader
          title="Department directory"
          subtitle={loading ? 'Loading departments…' : `${meta.total ?? data.length} department${(meta.total ?? data.length) === 1 ? '' : 's'} found`}
        />
        <CardBody>
          {loading ? (
            <SkeletonRow rows={6} />
          ) : data.length === 0 ? (
            <EmptyState title="No departments" description="No departments match the current filters." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Departments matching the current filters</caption>
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th scope="col" className="px-2 py-2 font-medium">Name</th>
                    <th scope="col" className="px-2 py-2 font-medium">Code</th>
                    <th scope="col" className="px-2 py-2 font-medium">Description</th>
                    <th scope="col" className="px-2 py-2 font-medium">Counts</th>
                    <th scope="col" className="px-2 py-2 font-medium">Active</th>
                    <th scope="col" className="px-2 py-2 font-medium">Created</th>
                    <th scope="col" className="px-2 py-2 font-medium"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((d) => (
                    <tr key={d.id}>
                      <td className="px-2 py-2.5 font-medium text-slate-800">{d.name}</td>
                      <td className="px-2 py-2.5 text-slate-600">{d.code}</td>
                      <td className="px-2 py-2.5 text-slate-500">{d.description || '—'}</td>
                      <td className="px-2 py-2.5 text-slate-600">
                        {d._count.students} students · {d._count.academicSupervisors} supervisors · {d._count.placements} placements
                      </td>
                      <td className="px-2 py-2.5">
                        <StatusBadge status={d.isActive ? 'ACTIVE' : 'INACTIVE'} />
                      </td>
                      <td className="px-2 py-2.5 text-slate-500">{formatDateTime(d.createdAt)}</td>
                      <td className="px-2 py-2.5">
                        <div className="flex justify-end gap-1">
                          <Button variant="secondary" size="sm" onClick={() => { setEditTarget(d); setForm({ name: d.name, code: d.code, description: d.description || '' }); setActionErr(''); }}>Edit</Button>
                          <Button variant={d.isActive ? 'danger' : 'secondary'} size="sm" onClick={() => setToggleTarget(d)}>
                            {d.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                          {/* Delete only when truly empty — no students, supervisors, placements or HOD profiles */}
                          {d._count.students === 0 && d._count.academicSupervisors === 0 && d._count.placements === 0 && (d._count.hods ?? 0) === 0 && (
                            <Button variant="danger" size="sm" onClick={() => setDeleteTarget(d)}>
                              Delete
                            </Button>
                          )}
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
        title="New Department"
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
          <Input label="Name" required value={form.name || ''} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          <Input
            label="Code"
            required
            value={form.code || ''}
            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
            hint="Short unique code (letters, numbers and dashes)."
          />
          <Input
            label="Description"
            value={form.description || ''}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
          />
        </div>
      </Modal>

      {editTarget && (
        <Modal
          open
          onClose={() => setEditTarget(null)}
          title={`Edit ${editTarget.name}`}
          size="md"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditTarget(null)} disabled={busy}>Cancel</Button>
              <Button onClick={saveEdit} loading={busy}>Save</Button>
            </div>
          }
        >
          {actionErr && <p role="alert" className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionErr}</p>}
          <div className="space-y-3">
            <Input label="Name" required value={form.name || ''} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            <Input
              label="Code"
              required
              value={form.code || ''}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
            />
            <Input
              label="Description"
              value={form.description || ''}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>
        </Modal>
      )}

      {toggleTarget && (
        <ConfirmDialog
          open
          onClose={() => setToggleTarget(null)}
          onConfirm={toggleStatus}
          loading={busy}
          title={toggleTarget.isActive ? 'Deactivate Department?' : 'Activate Department?'}
          message={toggleTarget.isActive
            ? 'The department will be hidden from active catalogs and HOD scoping until reactivated. Historical records are preserved.'
            : 'The department will be available for new placements, supervisors and assignments.'}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          open
          onClose={() => setDeleteTarget(null)}
          onConfirm={confirmDelete}
          loading={busy}
          title={`Delete "${deleteTarget.name}" permanently?`}
          message={
            `This will permanently remove the department (${deleteTarget.code}) from the database. ` +
            `This action cannot be undone. Only departments with no students, supervisors or placements can be deleted.`
          }
          confirmLabel="Delete permanently"
          variant="danger"
        />
      )}
    </div>
  );
}