import { useCallback, useEffect, useState } from 'react';
import { listStudents, createStudent } from './api';
import { getUserMe } from '../users/api';
import { listDepartments } from '../catalogs/api';
import { uploadImport, downloadImportTemplate } from '../imports/api';
import ActivationEmailNotice from '../auth/ActivationEmailNotice';
import { useAuthStore } from '../../stores/authStore';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Form';
import StatusBadge from '../../components/ui/StatusBadge';
import Badge from '../../components/ui/Badge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

const ACADEMIC_LEVEL_LABELS = {
  YEAR_1: 'Year 1',
  YEAR_2: 'Year 2',
  YEAR_3: 'Year 3',
  YEAR_4: 'Year 4',
  YEAR_5: 'Year 5',
};

const GENDER_OPTIONS = [
  { value: 'MALE',   label: 'Male' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'OTHER',  label: 'Other' },
];

const EMPTY_FORM = {
  firstName: '', lastName: '', studentId: '', email: '',
  programName: '', academicLevel: '', phone: '', gender: '',
  departmentId: '',
};

export default function StudentsPage() {
  const user          = useAuthStore((s) => s.user);
  const isCoordinator = user?.roles?.includes('COORDINATOR');
  const isHod         = user?.roles?.includes('HOD') && !isCoordinator;

  // For HOD: lock dept from /users/me. For Coordinator: pick from dropdown.
  const [hodDept,      setHodDept]      = useState(null);   // { id, name }
  const [departments,  setDepartments]  = useState([]);     // coordinator only
  const [departmentLoading, setDepartmentLoading] = useState(false);
  const [departmentLoadError, setDepartmentLoadError] = useState('');
  const [hodDeptError, setHodDeptError] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [form,       setForm]       = useState({ ...EMPTY_FORM });
  const [busy,       setBusy]       = useState(false);
  const [formErr,    setFormErr]    = useState('');
  const [activationEmailIssue, setActivationEmailIssue] = useState('');

  // Import state
  const [importOpen,    setImportOpen]    = useState(false);
  const [importFile,    setImportFile]    = useState(null);
  const [importDryRun,  setImportDryRun]  = useState(true);
  const [importBusy,    setImportBusy]    = useState(false);
  const [importErr,     setImportErr]     = useState('');
  const [importResult,  setImportResult]  = useState(null);

  const { data, meta, loading, error, params, setPage, setFilter, refresh } =
    usePagedList((p) => listStudents(p), { defaultParams: { limit: 20 } });

  const reloadDepartments = useCallback(async () => {
    setDepartmentLoading(true);
    setDepartmentLoadError('');
    try {
      const rows = await listDepartments({ isActive: true, limit: 200, sortBy: 'name', sortOrder: 'asc' });
      setDepartments(rows || []);
    } catch (err) {
      setDepartmentLoadError(getErrorMessage(err));
    } finally {
      setDepartmentLoading(false);
    }
  }, []);

  const reloadHodDepartment = useCallback(async () => {
    setHodDeptError('');
    try {
      const profile = await getUserMe();
      const dept = profile?.profile?.hod?.department;
      if (dept) setHodDept({ id: dept.id, name: dept.name });
      else setHodDeptError('Your account does not have an active HOD department profile.');
    } catch (err) {
      setHodDeptError(getErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    if (isHod) reloadHodDepartment();
    if (isCoordinator) reloadDepartments();
  }, [isHod, isCoordinator, reloadDepartments, reloadHodDepartment]);

  const field = (k) => (e) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const openCreate = () => {
    setForm({ ...EMPTY_FORM });
    setFormErr('');
    setCreateOpen(true);
  };

  const save = async () => {
    // Basic required-field check (server also validates)
    if (
      !form.firstName.trim() || !form.lastName.trim() ||
      !form.studentId.trim() || !form.email.trim() ||
      !form.programName.trim() || !form.academicLevel
    ) {
      setFormErr('First name, last name, student ID, email, program name, and academic level are required.');
      return;
    }
    if (isCoordinator && !form.departmentId) {
      setFormErr('Please select a department.');
      return;
    }

    setBusy(true);
    setFormErr('');
    try {
      const payload = {
        firstName:        form.firstName.trim(),
        lastName:         form.lastName.trim(),
        studentId:        form.studentId.trim(),
        email:            form.email.trim(),
        programName:      form.programName.trim(),
        academicLevel:    form.academicLevel,
        ...(form.phone.trim()  ? { phone:  form.phone.trim()  } : {}),
        ...(form.gender        ? { gender: form.gender        } : {}),
        // Coordinator sends departmentId; HOD's dept is resolved server-side
        ...(isCoordinator ? { departmentId: form.departmentId } : {}),
      };

      const created = await createStudent(payload);
      if (created.activationEmailSent) {
        toastSuccess(`Student "${payload.firstName} ${payload.lastName}" created. An activation link was emailed so they can set their password.`);
        setActivationEmailIssue('');
      } else {
        setActivationEmailIssue(created.user?.email || payload.email);
        toastError('Student account created, but the activation email could not be sent.');
      }
      setCreateOpen(false);
      refresh();
    } catch (err) {
      setFormErr(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const openImport = () => {
    setImportFile(null);
    setImportDryRun(true);
    setImportErr('');
    setImportResult(null);
    setImportOpen(true);
  };

  const downloadTemplate = async () => {
    try {
      const text = await downloadImportTemplate('students');
      const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url; a.download = 'import-students-template.csv';
      document.body.appendChild(a); a.click(); a.remove();
      URL.revokeObjectURL(url);
    } catch (err) { toastError(getErrorMessage(err)); }
  };

  const runImport = async () => {
    if (!importFile) { setImportErr('Choose a CSV file first.'); return; }
    setImportBusy(true); setImportErr(''); setImportResult(null);
    try {
      const data = await uploadImport('students', { file: importFile, dryRun: importDryRun });
      setImportResult(data);
      toastSuccess(importDryRun
        ? `Dry-run complete — ${data.job?.importedCount ?? 0} rows valid, ${data.job?.errorCount ?? 0} errors. No accounts created.`
        : `Import complete — ${data.job?.importedCount ?? 0} accounts created.`
      );
      if (!importDryRun) refresh();
    } catch (err) {
      setImportErr(getErrorMessage(err));
    } finally {
      setImportBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Students"
        subtitle={
          isHod
            ? `Students in ${hodDept?.name ?? 'your department'}. Use the filters to find a record, or import a CSV to add several students at once.`
            : 'All students across the university. Use the filters to find a record, or import a CSV to add several students at once.'
        }
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={openImport}>Import CSV</Button>
            <Button onClick={openCreate}>New student</Button>
          </div>
        }
      />

      <ActivationEmailNotice
        email={activationEmailIssue}
        accountType="Student account"
        onSent={() => setActivationEmailIssue('')}
      />

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3">
        <Input
          type="search"
          aria-label="Search students"
          placeholder="Search name, email or student ID…"
          className="w-full sm:w-72"
          value={params.search || ''}
          onChange={(e) => setFilter({ search: e.target.value || undefined, page: 1 })}
        />
        <Select
          aria-label="Filter by academic level"
          className="w-full sm:w-48"
          value={params.academicLevel || ''}
          onChange={(e) => setFilter({ academicLevel: e.target.value || undefined, page: 1 })}
        >
          <option value="">All levels</option>
          {Object.entries(ACADEMIC_LEVEL_LABELS).map(([v, l]) => (
            <option key={v} value={v}>{l}</option>
          ))}
        </Select>
        {isHod && hodDept && (
          <span className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-600">
            Department: <strong>{hodDept.name}</strong>
          </span>
        )}
      </div>

      {error && (
        <div className="mb-4">
          <ErrorState message={getErrorMessage(error)} onRetry={refresh} />
        </div>
      )}

      <Card>
        <CardHeader
          title="Student directory"
          subtitle={loading ? 'Loading students…' : `${meta.total ?? data.length} student${(meta.total ?? data.length) === 1 ? '' : 's'} found`}
        />
        <CardBody>
          {loading ? (
            <SkeletonRow rows={8} />
          ) : data.length === 0 ? (
            <EmptyState
              title="No students found"
              description="No students match the current filters."
              action={<Button onClick={openCreate}>New student</Button>}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Students matching the current filters</caption>
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th scope="col" className="px-2 py-2 font-medium">Name</th>
                    <th scope="col" className="px-2 py-2 font-medium">Student ID</th>
                    <th scope="col" className="px-2 py-2 font-medium">Email</th>
                    <th scope="col" className="px-2 py-2 font-medium">Program</th>
                    <th scope="col" className="px-2 py-2 font-medium">Level</th>
                    <th scope="col" className="px-2 py-2 font-medium">Department</th>
                    <th scope="col" className="px-2 py-2 font-medium">Status</th>
                    <th scope="col" className="px-2 py-2 font-medium">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-2 py-2.5 font-medium text-slate-800">
                        {s.user?.firstName} {s.user?.lastName}
                      </td>
                      <td className="px-2 py-2.5 font-mono text-slate-700">{s.studentId}</td>
                      <td className="px-2 py-2.5 text-slate-600">{s.user?.email}</td>
                      <td className="px-2 py-2.5 text-slate-600">{s.programName}</td>
                      <td className="px-2 py-2.5 text-slate-600">
                        {ACADEMIC_LEVEL_LABELS[s.academicLevel] ?? s.academicLevel}
                      </td>
                      <td className="px-2 py-2.5 text-slate-600">{s.department?.name ?? '—'}</td>
                      <td className="px-2 py-2.5">
                        <StatusBadge status={s.user?.isActive ? 'ACTIVE' : 'INACTIVE'} />
                      </td>
                      <td className="px-2 py-2.5 text-slate-500">{formatDateTime(s.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      <Pagination
        page={meta.page}
        totalPages={meta.totalPages}
        total={meta.total}
        onPageChange={setPage}
      />

      {/* ── New Student Modal ─────────────────────────────────────────── */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New student"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={save} loading={busy}>
              Create student
            </Button>
          </div>
        }
      >
        {formErr && (
          <p role="alert" className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {formErr}
          </p>
        )}

        <div className="space-y-3">
          {/* Name */}
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="First name"
              required
              value={form.firstName}
              onChange={field('firstName')}
              placeholder="e.g. Abebe"
            />
            <Input
              label="Last name"
              required
              value={form.lastName}
              onChange={field('lastName')}
              placeholder="e.g. Kebede"
            />
          </div>

          {/* Student ID */}
          <Input
            label="Student ID"
            required
            value={form.studentId}
            onChange={field('studentId')}
            placeholder="e.g. UGR/0001/14"
          />

          {/* Email */}
          <Input
            label="Email"
            type="email"
            required
            value={form.email}
            onChange={field('email')}
            placeholder="student@university.edu"
          />

          {/* Program + Level */}
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Program name"
              required
              value={form.programName}
              onChange={field('programName')}
              placeholder="e.g. Mechanical Engineering"
            />
            <Select
              label="Academic level"
              required
              value={form.academicLevel}
              onChange={field('academicLevel')}
            >
              <option value="">Select level</option>
              {Object.entries(ACADEMIC_LEVEL_LABELS).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </Select>
          </div>

          {/* Phone + Gender */}
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Phone (optional)"
              value={form.phone}
              onChange={field('phone')}
              placeholder="+251 91 234 5678"
            />
            <Select
              label="Gender (optional)"
              value={form.gender}
              onChange={field('gender')}
            >
              <option value="">Not specified</option>
              {GENDER_OPTIONS.map((g) => (
                <option key={g.value} value={g.value}>{g.label}</option>
              ))}
            </Select>
          </div>

          {/* Department — locked label for HOD, dropdown for Coordinator */}
          <div>
            <p className="mb-1 text-sm font-medium text-slate-700">
              Department <span className="text-red-500">*</span>
            </p>
            {isHod ? (
              <>
                <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800">
                  {hodDept?.name ?? 'Loading…'}
                  {hodDept && <span className="ml-2 text-xs text-slate-400">(your department — fixed)</span>}
                </div>
                {hodDeptError && (
                  <div role="alert" className="mt-2 flex items-center justify-between gap-3 text-sm text-red-700">
                    <span>{hodDeptError}</span>
                    <Button variant="secondary" size="sm" onClick={reloadHodDepartment}>Retry</Button>
                  </div>
                )}
              </>
            ) : (
              <Select
                value={form.departmentId}
                onChange={field('departmentId')}
                required
                disabled={departmentLoading || departments.length === 0}
              >
                <option value="">
                  {departmentLoading ? 'Loading departments…' : 'Select department'}
                </option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} {d.code ? `(${d.code})` : ''}
                  </option>
                ))}
              </Select>
            )}
            {isCoordinator && departmentLoadError && (
              <div role="alert" className="mt-2 flex items-center justify-between gap-3 text-sm text-red-700">
                <span>Could not load departments: {departmentLoadError}</span>
                <Button variant="secondary" size="sm" onClick={reloadDepartments} loading={departmentLoading}>Retry</Button>
              </div>
            )}
            {isCoordinator && !departmentLoading && !departmentLoadError && departments.length === 0 && (
              <p className="mt-2 text-sm text-amber-700">No active departments found. Create a department before adding students.</p>
            )}
          </div>

          {/* Email Activation Info */}
          <p className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
            <strong>ℹ️ No temporary password needed.</strong> The student will receive an activation email,
            follow its link, and set their own password before signing in.
          </p>
        </div>
      </Modal>
      {/* ── Import Modal ──────────────────────────────────────────────── */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import students from CSV"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setImportOpen(false)} disabled={importBusy}>Close</Button>
            <Button onClick={runImport} loading={importBusy} disabled={!importFile}>
              {importDryRun ? 'Validate (dry run)' : 'Import students'}
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Dept notice */}
          {isHod && hodDept && (
            <div className="rounded-md border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm text-indigo-800">
              All imported students will be assigned to <strong>{hodDept.name}</strong>.
              The department column in the CSV is ignored — students are always locked to your department.
            </div>
          )}

          {/* Step 1: Download template */}
          <div>
            <p className="mb-1 text-sm font-semibold text-slate-700">Step 1 — Download the CSV template</p>
            <Button variant="secondary" size="sm" onClick={downloadTemplate}>
              Download template
            </Button>
            <p className="mt-1 text-xs text-slate-500">
              Fill it in with student data. Required columns:
              firstName, lastName, email, studentId, departmentCode, programName, academicLevel.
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
                aria-label="Student CSV file"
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

          {/* Results */}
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
                  <caption className="sr-only">Row-level results for the student CSV import</caption>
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
                            ? (r.data?.tempPassword
                                ? <span>Temp password: <code className="rounded bg-slate-100 px-1">{r.data.tempPassword}</code></span>
                                : 'Valid')
                            : (r.errors || []).join('; ')}
                        </td>
                      </tr>
                    ))}
                    {(importResult.rows || []).length === 0 && (
                      <tr><td colSpan={3} className="px-3 py-4 text-center text-slate-500">{importResult.job?.status === 'FAILED' ? 'No rows processed.' : 'No data rows found.'}</td></tr>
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
