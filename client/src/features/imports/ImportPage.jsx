import { useCallback, useEffect, useRef, useState } from 'react';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Form';
import { EmptyState } from '../../components/ui/EmptyState';
import Badge from '../../components/ui/Badge';
import { toastSuccess, toastError } from '../../components/ui/Toast';
import { getErrorMessage } from '../../services/api';
import { downloadImportTemplate, uploadImport, listImportJobs, getImportJob } from './api';

const TYPE_LABELS = { students: 'Students', staff: 'Academic Supervisors' };
const JOB_STATUS_UI = {
  COMPLETED: { tone: 'green', label: 'Completed' },
  FAILED: { tone: 'red', label: 'Failed' },
  PROCESSING: { tone: 'amber', label: 'Processing' },
  PENDING: { tone: 'amber', label: 'Pending' },
};
const ROW_STATUS_UI = { SUCCESS: 'green', ERROR: 'red', FAILED: 'red' };

export default function ImportPage() {
  const [importType, setImportType] = useState('students');
  const [file, setFile] = useState(null);
  const [dryRun, setDryRun] = useState(true);
  const [busy, setBusy] = useState(false);
  const [actionErr, setActionErr] = useState('');
  const [result, setResult] = useState(null);
  const [resultType, setResultType] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [jobsLoaded, setJobsLoaded] = useState(false);
  const [jobsErr, setJobsErr] = useState('');
  const [detailId, setDetailId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailErr, setDetailErr] = useState('');
  const [templateErr, setTemplateErr] = useState('');
  const fileRef = useRef(null);

  const refreshJobs = useCallback(async () => {
    setJobsErr('');
    try {
      const data = await listImportJobs();
      setJobs(data?.items || []);
      setJobsLoaded(true);
    } catch (err) {
      setJobsErr(getErrorMessage(err));
      setJobsLoaded(true);
    }
  }, []);

  useEffect(() => { refreshJobs(); }, [refreshJobs]);

  const save = async () => {
    if (!file) { setActionErr('Choose a CSV file first.'); return; }
    setBusy(true); setActionErr('');
    try {
      const data = await uploadImport(importType, { file, dryRun });
      setResult(data);
      setResultType(importType);
      toastSuccess(dryRun ? 'Dry-run completed — no accounts created' : 'Import completed');
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
      refreshJobs();
    } catch (err) {
      setActionErr(getErrorMessage(err));
      toastError(getErrorMessage(err));
    } finally { setBusy(false); }
  };

  const openDetail = async (id) => {
    setDetailId(id); setDetail(null); setDetailErr('');
    try {
      const data = await getImportJob(id);
      setDetail(data);
    } catch (err) { setDetailErr(getErrorMessage(err)); }
  };

  const downloadTemplate = async (type) => {
    setTemplateErr('');
    try {
      const text = await downloadImportTemplate(type);
      const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `import-${type}-template.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) { setTemplateErr(getErrorMessage(err)); }
  };

  const rows = result?.rows || [];
  const job = result?.job;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bulk import"
        subtitle="Onboard students and academic supervisors from CSV (COORDINATOR). Download the template, validate the file with a dry run, then import it when the results look correct."
      />

      <Card>
        <CardHeader
          title="Upload CSV"
          subtitle="Each row must match the selected import template. Dry runs validate the file without creating accounts."
        />
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-end gap-4">
            <div className="w-full sm:w-56">
              <Select
                label="Import type"
                value={importType}
                onChange={(e) => { setImportType(e.target.value); setResult(null); }}
                hint="Choose the record type the CSV contains."
              >
                <option value="students">Students</option>
                <option value="staff">Academic Supervisors</option>
              </Select>
            </div>
            <div className="flex items-center gap-2 self-end pb-0.5">
              <Button variant="secondary" size="sm" onClick={() => downloadTemplate(importType)}>Download CSV template</Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="cursor-pointer rounded-lg border border-dashed border-slate-300 px-4 py-2 text-sm text-slate-600 hover:border-indigo-400 focus-within:border-indigo-500 focus-within:ring-1 focus-within:ring-indigo-500">
              {file ? file.name : 'Choose CSV file…'}
              <input
                ref={fileRef}
                type="file"
                accept=".csv"
                aria-label="CSV file to import"
                className="hidden"
                onChange={(e) => { setFile(e.target.files?.[0] || null); setResult(null); setActionErr(''); }}
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={dryRun}
                onChange={(e) => setDryRun(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 ui-focus"
              />
              Dry run (validate only, do not create accounts)
            </label>
            <Button onClick={save} loading={busy} disabled={!file}>
              {busy ? 'Importing…' : dryRun ? 'Validate file' : 'Import file'}
            </Button>
          </div>

          {templateErr && <p role="alert" className="text-sm text-red-600">{templateErr}</p>}
          {actionErr && <p role="alert" className="text-sm text-red-600">{actionErr}</p>}

          {result && job && (
            <section className="overflow-hidden rounded-lg border border-slate-200" aria-labelledby="import-result-title">
              <div className="bg-slate-50 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p id="import-result-title" className="text-sm font-medium text-slate-800">
                    {job.dryRun ? 'Validation' : 'Import'} {job.status === 'FAILED' ? 'failed' : 'finished'}
                  </p>
                  <Badge tone={JOB_STATUS_UI[job.status]?.tone || 'slate'} size="sm">
                    {JOB_STATUS_UI[job.status]?.label || job.status}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {job.importedCount} imported · {job.errorCount} errors · {job.expectedCount} rows
                  {job.dryRun ? ' · dry run (no accounts created)' : ''}
                </p>
                {!job.dryRun && rows.some((row) => row.data?.tempPassword) && (
                  <p role="note" className="mt-2 text-xs text-amber-800">
                    Temporary passwords are shown only in this result. Save and share them securely now; import history does not retain them.
                  </p>
                )}
                {job.status === 'FAILED' && job.error && (
                  <p role="alert" className="mt-1 text-sm text-red-600">{job.error}</p>
                )}
              </div>
              <div className="max-h-96 overflow-auto">
                <table className="w-full text-left text-sm">
                  <caption className="sr-only">Per-row results for the selected import</caption>
                  <thead className="sticky top-0 bg-slate-100 text-xs uppercase text-slate-500">
                    <tr>
                      <th scope="col" className="px-3 py-2">Row</th>
                      <th scope="col" className="px-3 py-2">Result</th>
                      <th scope="col" className="px-3 py-2">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={`${r.rowNumber}`} className="border-t border-slate-100">
                        <td className="px-3 py-2">{r.rowNumber}</td>
                        <td className="px-3 py-2">
                          <Badge tone={ROW_STATUS_UI[r.status] || 'slate'} size="sm">
                            {r.status === 'SUCCESS' ? 'Success' : 'Error'}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {r.status === 'SUCCESS'
                            ? (r.data?.tempPassword ? <>Temp password: <code className="rounded bg-slate-100 px-1">{r.data.tempPassword}</code></> : 'Valid')
                            : r.errors?.join('; ')}
                        </td>
                      </tr>
                    ))}
                    {rows.length === 0 && (
                      <tr><td colSpan={3} className="px-3 py-6 text-center text-slate-500">{job.status === 'FAILED' ? 'No rows processed.' : 'No data rows found.'}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Recent imports"
          subtitle={jobsLoaded ? `${jobs.length} recent import${jobs.length === 1 ? '' : 's'}` : 'Loading import history…'}
        />
        <CardBody>
          {jobsErr && <p role="alert" className="mb-2 text-sm text-red-600">{jobsErr}</p>}
          {detailId && detail && (
            <div className="mb-4 rounded-lg border border-slate-200 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-slate-800">
                  {detail.job?.fileName}
                  <span className="ml-2 text-slate-500">{detail.job?.importedCount} imported · {detail.job?.errorCount} errors</span>
                </p>
                <Button variant="secondary" size="sm" onClick={() => setDetailId(null)}>Close</Button>
              </div>
              {detailErr && <p role="alert" className="mt-2 text-sm text-red-600">{detailErr}</p>}
              <div className="overflow-x-auto">
                <table className="mt-2 w-full text-left text-xs">
                  <caption className="sr-only">Row-level detail for {detail.job?.fileName || 'selected import'}</caption>
                  <thead className="text-slate-500 uppercase">
                    <tr>
                      <th scope="col" className="px-2 py-1">Row</th>
                      <th scope="col" className="px-2 py-1">Status</th>
                      <th scope="col" className="px-2 py-1">Errors</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.rows?.map((r) => (
                      <tr key={r.id} className="border-t border-slate-100">
                        <td className="px-2 py-1">{r.rowNumber}</td>
                        <td className="px-2 py-1">
                          <Badge tone={ROW_STATUS_UI[r.status] || 'slate'} size="sm">{r.status}</Badge>
                        </td>
                        <td className="px-2 py-1 text-red-600">{r.errors?.join('; ') || (r.data?.tempPassword ? 'Temp password set' : '—')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {jobsLoaded && jobs.length === 0 && <EmptyState title="No imports yet" description="Upload a CSV above to get started." />}
          <ul className="divide-y divide-slate-100">
            {jobs.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div>
                  <span className="font-medium text-slate-800">{j.importType === 'staff' ? 'Academic Supervisors' : 'Students'}</span>
                  <span className="ml-2 text-slate-500">{j.fileName}</span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-slate-500">{j.importedCount} imported · {j.errorCount} errors</span>
                  <Badge tone={JOB_STATUS_UI[j.status]?.tone || 'slate'} size="sm">
                    {JOB_STATUS_UI[j.status]?.label || j.status}
                  </Badge>
                  <Button variant="secondary" size="sm" onClick={() => openDetail(j.id)}>Details</Button>
                </div>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
    </div>
  );
}