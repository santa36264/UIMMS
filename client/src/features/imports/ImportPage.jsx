import { useCallback, useEffect, useRef, useState } from 'react';
import Card, { CardBody } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Button from '../../components/ui/Button';
import { Input } from '../../components/ui/Form';
import { EmptyState } from '../../components/ui/EmptyState';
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
        title="Bulk Import"
        subtitle="Onboard students and academic supervisors from a CSV template (COORDINATOR)."
      />

      <Card>
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-end gap-4">
            <div className="min-w-40">
              <Input
                label="Import type"
                as="select"
                value={importType}
                onChange={(e) => { setImportType(e.target.value); setResult(null); }}
              >
                <option value="students">Students</option>
                <option value="staff">Academic Supervisors</option>
              </Input>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => downloadTemplate(importType)}>Download CSV template</Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="cursor-pointer rounded-lg border border-dashed border-gray-300 px-4 py-2 text-sm text-gray-600 hover:border-indigo-400">
              {file ? file.name : 'Choose CSV file…'}
              <input
                ref={fileRef}
                type="file"
                accept=".csv"
                className="hidden"
                onChange={(e) => { setFile(e.target.files?.[0] || null); setResult(null); setActionErr(''); }}
              />
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={dryRun} onChange={(e) => setDryRun(e.target.checked)} className="h-4 w-4 rounded border-gray-300" />
              Dry run (validate, do not create accounts)
            </label>
            <Button onClick={save} loading={busy} disabled={!file}>{busy ? 'Importing…' : dryRun ? 'Validate copy' : 'Import'}</Button>
          </div>

          {templateErr && <p className="text-sm text-red-600">{templateErr}</p>}
          {actionErr && <p className="text-sm text-red-600">{actionErr}</p>}

          {result && job && (
            <div className="overflow-hidden rounded-lg border border-gray-200">
              <div className="bg-gray-50 px-4 py-3">
                <p className="text-sm font-medium text-gray-800">
                  Import {job.status === 'FAILED' ? 'failed' : 'finished'}
                  <span className="ml-2 text-gray-500">
                    {job.importedCount} imported · {job.errorCount} errors · {job.expectedCount} rows
                    {job.dryRun ? ' · dry run' : ''}
                  </span>
                </p>
                {job.status === 'FAILED' && job.error && <p className="mt-1 text-sm text-red-600">{job.error}</p>}
              </div>
              <div className="max-h-96 overflow-auto">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-gray-100 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Result</th>
                      <th className="px-3 py-2">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={`${r.rowNumber}`} className="border-t border-gray-100">
                        <td className="px-3 py-2">{r.rowNumber}</td>
                        <td className="px-3 py-2">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                            r.status === 'SUCCESS' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                          }`}>
                            {r.status === 'SUCCESS' ? 'Success' : 'Error'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-gray-600">
                          {r.status === 'SUCCESS'
                            ? (r.data?.tempPassword ? <>Temp password: <code className="rounded bg-gray-100 px-1">{r.data.tempPassword}</code></> : 'Valid')
                            : r.errors?.join('; ')}
                        </td>
                      </tr>
                    ))}
                    {rows.length === 0 && (
                      <tr><td colSpan={3} className="px-3 py-6 text-center text-gray-500">{job.status === 'FAILED' ? 'No rows processed.' : 'No data rows found.'}</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardBody>
          <h3 className="mb-3 text-sm font-semibold text-gray-800">Recent imports</h3>
          {jobsErr && <p className="mb-2 text-sm text-red-600">{jobsErr}</p>}
          {detailId && detail && (
            <div className="mb-4 rounded-lg border border-gray-200 p-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-gray-800">
                  {detail.job?.fileName}
                  <span className="ml-2 text-gray-500">{detail.job?.importedCount} imported · {detail.job?.errorCount} errors</span>
                </p>
                <Button variant="secondary" size="sm" onClick={() => setDetailId(null)}>Close</Button>
              </div>
              {detailErr && <p className="mt-2 text-sm text-red-600">{detailErr}</p>}
              <div className="overflow-x-auto">
                <table className="mt-2 w-full text-left text-xs">
                  <thead className="text-gray-500 uppercase">
                    <tr>
                      <th className="px-2 py-1">Row</th>
                      <th className="px-2 py-1">Status</th>
                      <th className="px-2 py-1">Errors</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.rows?.map((r) => (
                      <tr key={r.id} className="border-t border-gray-100">
                        <td className="px-2 py-1">{r.rowNumber}</td>
                        <td className="px-2 py-1">{r.status}</td>
                        <td className="px-2 py-1 text-red-600">{r.errors?.join('; ') || r.data?.tempPassword ? `Temp password set` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          {jobsLoaded && jobs.length === 0 && <EmptyState title="No imports yet" description="Upload a CSV above to get started." />}
          {jobs.map((j) => (
            <div key={j.id} className="flex items-center justify-between border-b border-gray-100 py-2 text-sm">
              <div>
                <span className="font-medium text-gray-800">{j.importType === 'staff' ? 'Academic Supervisors' : 'Students'}</span>
                <span className="ml-2 text-gray-500">{j.fileName}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-gray-500">{j.importedCount} imported · {j.errorCount} errors</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${(JOB_STATUS_UI[j.status]?.tone === 'green' ? 'bg-emerald-100 text-emerald-700' : JOB_STATUS_UI[j.status]?.tone === 'red' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700')}`}>
                  {JOB_STATUS_UI[j.status]?.label || j.status}
                </span>
                <Button variant="secondary" size="sm" onClick={() => openDetail(j.id)}>Details</Button>
              </div>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}