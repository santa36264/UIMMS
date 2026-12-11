import { useEffect, useState } from 'react';
import {
  listAcademicSupervisors,
  createAcademicSupervisor,
  updateAcademicSupervisor,
  setAcademicSupervisorStatus,
} from './api';
import { uploadImport, downloadImportTemplate } from '../imports/api';
import { useAuthStore } from '../../stores/authStore';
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
import { listDepartments } from '../catalogs/api';
import ActivationEmailNotice from '../auth/ActivationEmailNotice';

const EMPTY_CREATE = {
  firstName: '', lastName: '', email: '', phone: '',
  specialization: '', departmentId: '',
};

const EMPTY_EDIT = {
  firstName: '', lastName: '', email: '', phone: '', specialization: '',
};

export default function AcademicSupervisorsPage() {
  const user = useAuthStore((s) => s.user);
  const isHod  = user?.roles?.includes('HOD');
  const isCoordinator = user?.roles?.includes('COORDINATOR');
  const canManage = isHod || isCoordinator;

  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listAcademicSupervisors(p),
    { defaultParams: { limit: 10 } }
  );

  const [search, setSearch]           = useState('');
  const [createOpen, setCreateOpen]   = useState(false);
  const [editTarget, setEditTarget]   = useState(null);
  const [toggleTarget, setToggleTarget] = useState(null);
  const [createForm, setCreateForm]   = useState({ ...EMPTY_CREATE });
  const [editForm, setEditForm]       = useState({ ...EMPTY_EDIT });
  const [departments, setDepartments] = useState([]);
  const [departmentLoadError, setDepartmentLoadError] = useState('');
  const [busy, setBusy]               = useState(false);
  const [createErr, setCreateErr]     = useState('');
  const [editErr, setEditErr]         = useState('');
  const [activationEmailIssue, setActivationEmailIssue] = useState('');

  // ── Import state ─────────────────────────────────────────────────────────
  const [importOpen,   setImportOpen]   = useState(false);
  const [importFile,   setImportFile]   = useState(null);
  const [importDryRun, setImportDryRun] = useState(true);
  const [importBusy,   setImportBusy]   = useState(false);
  const [importErr,    setImportErr]    = useState('');
  const [importResult, setImportResult] = useState(null);

  const applySearch = () =>
    setFilter({ search: search.trim() || undefined, page: 1 });

  useEffect(() => {
    if (!isCoordinator) return;
    listDepartments({ isActive: true, limit: 200, sortBy: 'name', sortOrder: 'asc' })
      .then(setDepartments)
      .catch((err) => setDepartmentLoadError(getErrorMessage(err)));
  }, [isCoordinator]);

  // ── Create ──────────────────────────────────────────────────────────────
  const create = async () => {
    if (!createForm.firstName?.trim() || !createForm.lastName?.trim()) {
      setCreateErr('First name and last name are required.');
      return;
    }
    if (!createForm.email?.trim()) {
      setCreateErr('Email is required.');
      return;
    }
    if (isCoordinator && !createForm.departmentId) {
      setCreateErr('Please select a department.');
      return;
    }
    setBusy(true);
    setCreateErr('');
    try {
      const created = await createAcademicSupervisor({
        firstName:         createForm.firstName.trim(),
        lastName:          createForm.lastName.trim(),
        email:             createForm.email.trim(),
        phone:             createForm.phone?.trim() || undefined,
        specialization:    createForm.specialization?.trim() || undefined,
        ...(isCoordinator ? { departmentId: createForm.departmentId } : {}),
      });
      if (created.activationEmailSent) {
        toastSuccess('Academic advisor created and activation email sent.');
        setActivationEmailIssue('');
      } else {
        setActivationEmailIssue(created.user?.email || createForm.email.trim());
        toastError('Academic advisor created, but the activation email could not be sent.');
      }
      setCreateOpen(false);
      refresh();
    } catch (err) {
      setCreateErr(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  // ── Edit ────────────────────────────────────────────────────────────────
  const openEdit = (p) => {
    setEditTarget(p);
    setEditForm({
      firstName:      p.user.firstName,
      lastName:       p.user.lastName,
      email:          p.user.email,
      phone:          p.user.phone || '',
      specialization: p.specialization || '',
    });
    setEditErr('');
  };

  const saveEdit = async () => {
    if (!editForm.firstName?.trim() || !editForm.lastName?.trim() || !editForm.email?.trim()) {
      setEditErr('First name, last name and email are required.');
      return;
    }
    setBusy(true);
    setEditErr('');
    try {
      await updateAcademicSupervisor(editTarget.id, {
        firstName:      editForm.firstName.trim(),
        lastName:       editForm.lastName.trim(),
        email:          editForm.email.trim(),
        phone:          editForm.phone?.trim() || null,
        specialization: editForm.specialization?.trim() || null,
      });
      toastSuccess('Academic advisor updated');
      setEditTarget(null);
      refresh();
    } catch (err) {
      setEditErr(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  // ── Import handlers ──────────────────────────────────────────────────────
  const openImport = () => {
    setImportFile(null);
    setImportDryRun(true);
    setImportErr('');
    setImportResult(null);
    setImportOpen(true);
  };

  const downloadTemplate = async () => {
    try {
      const text = await downloadImportTemplate('staff');
      const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url; a.download = 'import-academic-advisors-template.csv';
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    } catch (err) { toastError(getErrorMessage(err)); }
  };

  const runImport = async () => {
    if (!importFile) { setImportErr('Choose a CSV file first.'); return; }
    setImportBusy(true); setImportErr(''); setImportResult(null);
    try {
      const data = await uploadImport('staff', { file: importFile, dryRun: importDryRun });
      setImportResult(data);
      toastSuccess(importDryRun
        ? `Dry-run complete — ${data.job?.importedCount ?? 0} rows valid, ${data.job?.errorCount ?? 0} errors. No accounts created.`
        : `Import complete — ${data.job?.importedCount ?? 0} advisors created.`
      );
      if (!importDryRun) refresh();
    } catch (err) {
      setImportErr(getErrorMessage(err));
    } finally {
      setImportBusy(false);
    }
  };

  // ── Toggle active ────────────────────────────────────────────────────────
  const toggleStatus = async () => {    setBusy(true);
    try {
      await setAcademicSupervisorStatus(toggleTarget.id, !toggleTarget.isActive);
      toastSuccess(toggleTarget.isActive ? 'Academic advisor deactivated' : 'Academic advisor activated');
      setToggleTarget(null);
      refresh();
    } catch (err) {
      toastError(getErrorMessage(err));
      setToggleTarget(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Academic advisors"
        subtitle={
          isHod
            ? 'Academic advisors in your department. Use the filters to find a record, or import a CSV to add several advisors at once.'
            : 'All academic advisors across all departments. Use the filters to find a record, or import a CSV to add several advisors at once.'
        }
        actions={
          canManage
            ? <div className="flex gap-2">
                <Button variant="secondary" onClick={openImport}>Import CSV</Button>
                <Button onClick={() => { setCreateForm({ ...EMPTY_CREATE }); setCreateErr(''); setCreateOpen(true); }}>
                  New advisor
                </Button>
              </div>
            : null
        }
      />

      <ActivationEmailNotice
        email={activationEmailIssue}
        accountType="Academic advisor account"
        onSent={() => setActivationEmailIssue('')}
      />

      {/* ── Filters ──────────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-2">
          <Input
            type="search"
            aria-label="Search academic advisors"
            placeholder="Search by name or email…"
            className="w-full sm:w-64"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') applySearch(); }}
          />
          <Button variant="secondary" onClick={applySearch}>Search</Button>
        </div>
        <Select
          aria-label="Filter by active status"
          className="w-full sm:w-44"
          value={params.isActive === undefined ? '' : String(params.isActive)}
          onChange={(e) => setFilter({ isActive: e.target.value === '' ? undefined : e.target.value, page: 1 })}
        >
          <option value="">All statuses</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </Select>
      </div>

      {error && (
        <div className="mb-4">
          <ErrorState message={getErrorMessage(error)} onRetry={refresh} />
        </div>
      )}

      {/* ── Table ────────────────────────────────────────────────────────── */}
      <Card>
        <CardHeader
          title="Advisor directory"
          subtitle={loading ? 'Loading advisors…' : `${meta.total ?? data.length} advisor${(meta.total ?? data.length) === 1 ? '' : 's'} found`}
        />
        <CardBody>
          {loading ? (
            <SkeletonRow rows={6} />
          ) : data.length === 0 ? (
            <EmptyState
              title="No academic advisors"
              description={
                canManage
                  ? 'No advisors found. Create the first one using the button above.'
                  : 'No academic advisors found.'
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Academic advisors matching the current filters</caption>
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th scope="col" className="px-2 py-2 font-medium">Name</th>
                    <th scope="col" className="px-2 py-2 font-medium">Email</th>
                    <th scope="col" className="px-2 py-2 font-medium">Phone</th>
                    <th scope="col" className="px-2 py-2 font-medium">Specialization</th>
                    {isCoordinator && <th scope="col" className="px-2 py-2 font-medium">Department</th>}
                    <th scope="col" className="px-2 py-2 font-medium">Active</th>
                    <th scope="col" className="px-2 py-2 font-medium">Created</th>
                    {canManage && <th scope="col" className="px-2 py-2 font-medium"><span className="sr-only">Actions</span></th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-2 py-2.5 font-medium text-slate-800">
                        {p.user.firstName} {p.user.lastName}
                      </td>
                      <td className="px-2 py-2.5 text-slate-600">
                        <a href={`mailto:${p.user.email}`} className="text-indigo-600 hover:underline">
                          {p.user.email}
                        </a>
                      </td>
                      <td className="px-2 py-2.5 text-slate-500">{p.user.phone || '—'}</td>
                      <td className="px-2 py-2.5 text-slate-500">{p.specialization || '—'}</td>
                      {isCoordinator && (
                        <td className="px-2 py-2.5 text-slate-500">
                          {p.department?.name || '—'}
                          {p.department?.code ? <span className="ml-1 text-xs text-slate-400">({p.department.code})</span> : null}
                        </td>
                      )}
                      <td className="px-2 py-2.5">
                        <StatusBadge status={p.isActive ? 'ACTIVE' : 'INACTIVE'} />
                      </td>
                      <td className="px-2 py-2.5 text-slate-400 text-xs">{formatDateTime(p.createdAt)}</td>
                      {canManage && (
                        <td className="px-2 py-2.5">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openEdit(p)}
                            >
                              Edit
                            </Button>
                            <Button
                              variant={p.isActive ? 'danger' : 'secondary'}
                              size="sm"
                              onClick={() => setToggleTarget(p)}
                            >
                              {p.isActive ? 'Deactivate' : 'Activate'}
                            </Button>
                          </div>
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

      {/* ── Create Modal ─────────────────────────────────────────────────── */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New academic advisor"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={create} loading={busy}>Create</Button>
          </div>
        }
      >
        {createErr && (
          <p role="alert" className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {createErr}
          </p>
        )}
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="First name" required
              value={createForm.firstName}
              onChange={(e) => setCreateForm((f) => ({ ...f, firstName: e.target.value }))}
            />
            <Input
              label="Last name" required
              value={createForm.lastName}
              onChange={(e) => setCreateForm((f) => ({ ...f, lastName: e.target.value }))}
            />
          </div>
          <Input
            label="Email" type="email" required
            value={createForm.email}
            onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))}
          />
          <Input
            label="Phone"
            value={createForm.phone}
            onChange={(e) => setCreateForm((f) => ({ ...f, phone: e.target.value }))}
            placeholder="+251 91 234 5678"
          />
          <Input
            label="Specialization"
            value={createForm.specialization}
            onChange={(e) => setCreateForm((f) => ({ ...f, specialization: e.target.value }))}
            placeholder="e.g. Software Engineering, Embedded Systems"
          />
          {isCoordinator ? (
            <Select
              label="Department"
              required
              value={createForm.departmentId}
              onChange={(e) => setCreateForm((f) => ({ ...f, departmentId: e.target.value }))}
            >
              <option value="">Select department</option>
              {departments.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name} {department.code ? `(${department.code})` : ''}
                </option>
              ))}
            </Select>
          ) : isHod ? (
            <p className="text-sm text-slate-600">Department is automatically set to your department.</p>
          ) : null}
          {departmentLoadError && isCoordinator && (
            <p role="alert" className="text-sm text-red-700">{departmentLoadError}</p>
          )}
          <p className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
            An activation email will be sent to the advisor. They will use its link to set their own password.
          </p>
        </div>
      </Modal>

      {/* ── Edit Modal ───────────────────────────────────────────────────── */}
      {editTarget && (
        <Modal
          open
          onClose={() => setEditTarget(null)}
          title={`Edit — ${editTarget.user.firstName} ${editTarget.user.lastName}`}
          size="md"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditTarget(null)} disabled={busy}>Cancel</Button>
              <Button onClick={saveEdit} loading={busy}>Save changes</Button>
            </div>
          }
        >
          {editErr && (
            <p role="alert" className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {editErr}
            </p>
          )}
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="First name" required
                value={editForm.firstName}
                onChange={(e) => setEditForm((f) => ({ ...f, firstName: e.target.value }))}
              />
              <Input
                label="Last name" required
                value={editForm.lastName}
                onChange={(e) => setEditForm((f) => ({ ...f, lastName: e.target.value }))}
              />
            </div>
            <Input
              label="Email" type="email" required
              value={editForm.email}
              onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
            />
            <Input
              label="Phone"
              value={editForm.phone}
              onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
            />
            <Input
              label="Specialization"
              value={editForm.specialization}
              onChange={(e) => setEditForm((f) => ({ ...f, specialization: e.target.value }))}
              placeholder="e.g. Software Engineering"
            />
          </div>
        </Modal>
      )}

      {/* ── Toggle confirm ───────────────────────────────────────────────── */}
      {toggleTarget && (
        <ConfirmDialog
          open
          onClose={() => setToggleTarget(null)}
          onConfirm={toggleStatus}
          loading={busy}
          title={
            toggleTarget.isActive
              ? `Deactivate ${toggleTarget.user.firstName} ${toggleTarget.user.lastName}?`
              : `Activate ${toggleTarget.user.firstName} ${toggleTarget.user.lastName}?`
          }
          message={
            toggleTarget.isActive
              ? 'This advisor will lose access to their assignments until reactivated. Existing assignment history is preserved.'
              : 'This advisor will regain access to their assignments.'
          }
        />
      )}

      {/* ── Import Modal ─────────────────────────────────────────────────── */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import academic advisors from CSV"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setImportOpen(false)} disabled={importBusy}>Close</Button>
            <Button onClick={runImport} loading={importBusy} disabled={!importFile}>
              {importDryRun ? 'Validate (dry run)' : 'Import advisors'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Dept notice for HOD */}
          {isHod && (
            <div className="rounded-md border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm text-indigo-800">
              All imported advisors will be assigned to <strong>your department</strong>.
              The department column in the CSV is ignored — advisors are always locked to your department.
            </div>
          )}

          {/* Step 1: Download template */}
          <div>
            <p className="mb-1 text-sm font-semibold text-slate-700">Step 1 — Download the CSV template</p>
            <Button variant="secondary" size="sm" onClick={downloadTemplate}>
              Download template
            </Button>
            <p className="mt-1 text-xs text-slate-500">
              Fill it in with advisor data. Required columns:
              firstName, lastName, email.
              Optional: phone, specialization{isCoordinator ? ', departmentCode' : ''}.
              {isHod && ' (departmentCode is ignored for HOD — your dept is used automatically)'}
            </p>
          </div>

          {/* Step 2: Upload file */}
          <div>
            <p className="mb-1 text-sm font-semibold text-slate-700">Step 2 — Upload the filled CSV</p>
            <label className="inline-block cursor-pointer rounded-lg border border-dashed border-slate-300 px-4 py-2 text-sm text-slate-600 hover:border-indigo-400 focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500">
              {importFile ? importFile.name : 'Choose CSV file…'}
              <input
                type="file"
                accept=".csv"
                aria-label="Academic advisor CSV file"
                className="hidden"
                onChange={(e) => { setImportFile(e.target.files?.[0] || null); setImportResult(null); setImportErr(''); }}
              />
            </label>
            <p className="mt-1 text-xs text-slate-500">Only .csv files are accepted.</p>
          </div>

          {/* Step 3: Validate or import */}
          <div>
            <p className="mb-1 text-sm font-semibold text-slate-700">Step 3 — Validate or import</p>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={importDryRun}
                onChange={(e) => { setImportDryRun(e.target.checked); setImportResult(null); }}
                className="h-4 w-4 rounded border-slate-300 ui-focus"
              />
              Dry run — check every row without creating accounts
            </label>
            <p className="mt-1 text-xs text-slate-500">
              Keep this checked to review results first. Uncheck it only when you are ready to create accounts.
            </p>
          </div>

          {importErr && (
            <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {importErr}
            </p>
          )}

          {/* Results table */}
          {importResult && (
            <section role="status" className="overflow-hidden rounded-lg border border-slate-200">
              <div className="bg-slate-50 px-4 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium text-slate-800">
                    {importResult.job?.dryRun ? 'Validation' : 'Import'} {importResult.job?.status === 'FAILED' ? 'failed' : 'complete'}
                  </p>
                  <Badge tone={importResult.job?.status === 'FAILED' ? 'red' : 'green'} size="sm">
                    {importResult.job?.status === 'FAILED' ? 'Failed' : 'Finished'}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {importResult.job?.importedCount ?? 0} imported · {importResult.job?.errorCount ?? 0} errors · {importResult.job?.expectedCount ?? 0} rows
                  {importResult.job?.dryRun ? ' · dry run (no accounts created)' : ''}
                </p>
                {!importResult.job?.dryRun && (importResult.rows || []).some((row) => row.data?.tempPassword) && (
                  <p role="note" className="mt-2 text-xs text-amber-800">
                    Temporary passwords are shown only in this result. Save and share them securely now; import history does not retain them.
                  </p>
                )}
              </div>
              <div className="max-h-64 overflow-auto">
                <table className="w-full text-left text-xs">
                  <caption className="sr-only">Row-level results for the academic advisor CSV import</caption>
                  <thead className="sticky top-0 bg-slate-100 text-slate-500 uppercase">
                    <tr>
                      <th scope="col" className="px-3 py-1.5">Row</th>
                      <th scope="col" className="px-3 py-1.5">Result</th>
                      <th scope="col" className="px-3 py-1.5">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(importResult.rows || []).map((r) => (
                      <tr key={r.rowNumber} className="border-t border-slate-100">
                        <td className="px-3 py-1.5">{r.rowNumber}</td>
                        <td className="px-3 py-1.5">
                          <Badge tone={r.status === 'SUCCESS' ? 'green' : 'red'} size="sm">
                            {r.status === 'SUCCESS' ? 'Success' : 'Error'}
                          </Badge>
                        </td>
                        <td className="px-3 py-1.5 text-slate-600">
                          {r.status === 'SUCCESS'
                            ? r.data?.tempPassword
                              ? <>Temp password: <code className="rounded bg-slate-100 px-1">{r.data.tempPassword}</code></>
                              : 'Valid'
                            : r.errors?.join('; ')}
                        </td>
                      </tr>
                    ))}
                    {(!importResult.rows || importResult.rows.length === 0) && (
                      <tr>
                        <td colSpan={3} className="px-3 py-6 text-center text-slate-500">
                          {importResult.job?.status === 'FAILED' ? 'No rows processed.' : 'No data rows found.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </Modal>
    </div>
  );
}
