import { useState, useEffect } from 'react';
import { listInternshipConfigs, createInternshipConfig, updateInternshipConfig } from './api';
import { listDepartments } from '../departments/api';
import { listAcademicYears } from '../catalogs/api';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Input, Select, Textarea } from '../../components/ui/Form';
import Tabs from '../../components/ui/Tabs';
import Badge from '../../components/ui/Badge';
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';

const FREQ_OPTIONS = ['DAILY', 'WEEKLY', 'MONTHLY', 'MILESTONE', 'ALL'];
const DOCUMENT_TYPES = [
  { value: 'SUPPORT_LETTER', label: 'Support Letter' },
  { value: 'ACCEPTANCE_LETTER', label: 'Acceptance Letter' },
  { value: 'COMPANY_AGREEMENT', label: 'Company Agreement' },
  { value: 'INSURANCE', label: 'Insurance Certificate' },
  { value: 'MEDICAL_CLEARANCE', label: 'Medical Clearance' },
  { value: 'ID_COPY', label: 'ID Copy' },
];
const CLEARANCE_TYPES = [
  { value: 'COMPANY', label: 'Company Clearance' },
  { value: 'DEPARTMENT', label: 'Department Clearance' },
  { value: 'UNIVERSITY', label: 'University Clearance' },
];

const EMPTY = { 
  name: '', 
  departmentId: '', 
  academicYearId: '', 
  reportingFrequency: 'WEEKLY', 
  requiredReportTypes: 'DAILY,WEEKLY', 
  requiredDocuments: [], 
  clearanceRequirements: [],
  isActive: true, 
  effectiveFrom: '', 
  effectiveTo: '' 
};

export default function InternshipConfigurationsPage() {
  const { data, meta, loading, error, setPage, refresh } = usePagedList(
    p => listInternshipConfigs(p), { defaultParams: { limit: 10 } }
  );
  const [open, setOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [form, setForm] = useState({ ...EMPTY });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [departments, setDepartments] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [activeTab, setActiveTab] = useState('basic');

  useEffect(() => {
    // Load departments and academic years for the form
    Promise.all([
      listDepartments({ limit: 100, isActive: true }).catch(() => ({ data: [] })),
      listAcademicYears({ limit: 50, isActive: true }).catch(() => ({ data: [] }))
    ]).then(([depts, years]) => {
      setDepartments(depts.data || []);
      setAcademicYears(years.data || []);
    });
  }, []);

  const field = k => e => setForm(f => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const toggleArrayItem = (key, value) => {
    setForm(f => {
      const arr = f[key] || [];
      const exists = arr.includes(value);
      return { ...f, [key]: exists ? arr.filter(v => v !== value) : [...arr, value] };
    });
  };

  const openCreate = () => { 
    setEditTarget(null); 
    setForm({ ...EMPTY }); 
    setFormError(''); 
    setActiveTab('basic');
    setOpen(true); 
  };

  const openEdit = c => {
    setEditTarget(c);
    const reqDocs = Array.isArray(c.requiredDocuments) 
      ? c.requiredDocuments 
      : (c.requiredDocuments ? JSON.parse(c.requiredDocuments) : []);
    const clearReqs = Array.isArray(c.clearanceRequirements) 
      ? c.clearanceRequirements 
      : (c.clearanceRequirements ? JSON.parse(c.clearanceRequirements) : []);
    
    setForm({ 
      name: c.name, 
      departmentId: c.departmentId || '',
      academicYearId: c.academicYearId || '',
      reportingFrequency: c.reportingFrequency, 
      requiredReportTypes: c.requiredReportTypes, 
      requiredDocuments: reqDocs,
      clearanceRequirements: clearReqs,
      isActive: c.isActive, 
      effectiveFrom: c.effectiveFrom?.slice(0,10) ?? '', 
      effectiveTo: c.effectiveTo?.slice(0,10) ?? '' 
    });
    setFormError('');
    setActiveTab('basic');
    setOpen(true);
  };

  const save = async () => {
    if (!form.name.trim() || !form.effectiveFrom) { 
      setFormError('Name and effective-from date are required.'); 
      setActiveTab('basic');
      return; 
    }
    setBusy(true); setFormError('');
    try {
      const payload = {
        name: form.name.trim(),
        departmentId: form.departmentId || null,
        academicYearId: form.academicYearId || null,
        reportingFrequency: form.reportingFrequency,
        requiredReportTypes: form.requiredReportTypes,
        requiredDocuments: form.requiredDocuments.length > 0 ? form.requiredDocuments : null,
        clearanceRequirements: form.clearanceRequirements.length > 0 ? form.clearanceRequirements : null,
        isActive: Boolean(form.isActive),
        effectiveFrom: form.effectiveFrom,
        effectiveTo: form.effectiveTo || null,
      };
      if (editTarget) await updateInternshipConfig(editTarget.id, payload);
      else await createInternshipConfig(payload);
      toastSuccess(editTarget ? 'Configuration updated' : 'Configuration created');
      setOpen(false);
      refresh();
    } catch (e) { setFormError(getErrorMessage(e)); }
    finally { setBusy(false); }
  };

  const tabs = [
    { key: 'basic', label: 'Basic Info' },
    { key: 'reports', label: 'Reporting Rules' },
    { key: 'documents', label: 'Required Documents' },
    { key: 'clearance', label: 'Clearance Requirements' },
  ];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Internship configurations"
        subtitle="Define reporting rules, required documents and clearance requirements for a department, academic year or the whole university."
        actions={<Button onClick={openCreate}>New configuration</Button>}
      />

      {error && <div className="mb-4"><ErrorState message={getErrorMessage(error)} onRetry={refresh} /></div>}

      <Card>
        <CardHeader
          title="Configurations"
          subtitle={loading ? 'Loading configurations…' : `${meta.total ?? data.length} configuration${(meta.total ?? data.length) === 1 ? '' : 's'} found`}
        />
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
                <caption className="sr-only">Internship configurations</caption>
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th scope="col" className="px-2 py-2">Name</th>
                    <th scope="col" className="px-2 py-2">Scope</th>
                    <th scope="col" className="px-2 py-2">Reporting</th>
                    <th scope="col" className="px-2 py-2">Documents</th>
                    <th scope="col" className="px-2 py-2">Clearance</th>
                    <th scope="col" className="px-2 py-2">Effective</th>
                    <th scope="col" className="px-2 py-2">Status</th>
                    <th scope="col" className="px-2 py-2"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map(c => {
                    const reqDocs = Array.isArray(c.requiredDocuments) 
                      ? c.requiredDocuments 
                      : (c.requiredDocuments ? JSON.parse(c.requiredDocuments) : []);
                    const clearReqs = Array.isArray(c.clearanceRequirements) 
                      ? c.clearanceRequirements 
                      : (c.clearanceRequirements ? JSON.parse(c.clearanceRequirements) : []);
                    
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/60">
                        <td className="px-2 py-2.5 font-medium">{c.name}</td>
                        <td className="px-2 py-2.5 text-slate-600">
                          <div className="flex flex-col gap-0.5 text-xs">
                            <span>{c.department?.name ?? 'All Departments'}</span>
                            <span className="text-slate-400">{c.academicYear?.name ?? 'All Years'}</span>
                          </div>
                        </td>
                        <td className="px-2 py-2.5">
                          <Badge tone="slate" size="sm">{c.reportingFrequency}</Badge>
                        </td>
                        <td className="px-2 py-2.5 text-slate-500 text-xs">
                          {reqDocs.length > 0 ? `${reqDocs.length} required` : 'None'}
                        </td>
                        <td className="px-2 py-2.5 text-slate-500 text-xs">
                          {clearReqs.length > 0 ? `${clearReqs.length} types` : 'None'}
                        </td>
                        <td className="px-2 py-2.5 text-slate-500 text-xs">
                          {formatDate(c.effectiveFrom)}
                          {c.effectiveTo ? ` → ${formatDate(c.effectiveTo)}` : ''}
                        </td>
                        <td className="px-2 py-2.5">
                          <Badge tone={c.isActive ? 'green' : 'slate'} size="sm">
                            {c.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <Button size="sm" variant="secondary" onClick={() => openEdit(c)}>Edit</Button>
                        </td>
                      </tr>
                    );
                  })}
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
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={save} loading={busy}>Save</Button>
          </div>
        }
      >
        <div className="space-y-4">
          {formError && (
            <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {formError}
            </div>
          )}

          <Tabs tabs={tabs} active={activeTab} onChange={setActiveTab} ariaLabel="Configuration sections" />

          {/* Basic Info Tab */}
          {activeTab === 'basic' && (
            <div className="space-y-3 pt-2">
              <Input
                label="Configuration name"
                required
                value={form.name}
                onChange={field('name')}
                placeholder="e.g. IT 2025/2026 45-day internship"
                error={formError.includes('Name') ? 'A configuration name is required.' : undefined}
                hint="Use a name that identifies the department, year or programme cohort."
              />
              
              <Select
                label="Department (optional)"
                value={form.departmentId}
                onChange={field('departmentId')}
                hint="Leave blank to apply this configuration university-wide."
              >
                <option value="">All Departments (University-wide)</option>
                {departments.map(d => (
                  <option key={d.id} value={d.id}>{d.name} ({d.code})</option>
                ))}
              </Select>

              <Select
                label="Academic year (optional)"
                value={form.academicYearId}
                onChange={field('academicYearId')}
                hint="Leave blank to apply this configuration to all academic years."
              >
                <option value="">All Academic Years</option>
                {academicYears.map(y => (
                  <option key={y.id} value={y.id}>{y.name}</option>
                ))}
              </Select>

              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  type="date"
                  label="Effective from"
                  required
                  value={form.effectiveFrom}
                  onChange={field('effectiveFrom')}
                  error={formError.includes('effective-from') ? 'An effective-from date is required.' : undefined}
                />
                <Input
                  type="date"
                  label="Effective to (optional)"
                  value={form.effectiveTo}
                  onChange={field('effectiveTo')}
                  hint="Leave blank for an open-ended configuration."
                />
              </div>

              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!form.isActive}
                  onChange={field('isActive')}
                  className="rounded border-slate-300 text-indigo-600 ui-focus"
                />
                <span className="font-medium">Active configuration</span>
              </label>
            </div>
          )}

          {/* Reporting Rules Tab */}
          {activeTab === 'reports' && (
            <div className="space-y-3 pt-2">
              <Select 
                label="Reporting Frequency" 
                value={form.reportingFrequency} 
                onChange={field('reportingFrequency')}
              >
                {FREQ_OPTIONS.map(f => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </Select>

              <Input
                label="Required report types (comma-separated)"
                value={form.requiredReportTypes}
                onChange={field('requiredReportTypes')}
                placeholder="e.g. DAILY,WEEKLY,MONTHLY,FINAL"
                hint="Common types: DAILY, WEEKLY, MONTHLY, MILESTONE, FINAL."
              />
            </div>
          )}

          {/* Required Documents Tab */}
          {activeTab === 'documents' && (
            <div className="space-y-3 pt-2">
              <p className="text-sm text-slate-600">
                Select which documents students must submit before their internship can be activated:
              </p>
              <div className="space-y-2">
                {DOCUMENT_TYPES.map(doc => (
                  <label key={doc.value} className="flex items-center gap-2 rounded-md border border-slate-200 p-3 hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={(form.requiredDocuments || []).includes(doc.value)}
                      onChange={() => toggleArrayItem('requiredDocuments', doc.value)}
                      className="rounded border-slate-300 text-indigo-600 ui-focus"
                    />
                    <span className="text-sm font-medium">{doc.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Clearance Requirements Tab */}
          {activeTab === 'clearance' && (
            <div className="space-y-3 pt-2">
              <p className="text-sm text-slate-600">
                Select which clearances students must complete before receiving their final grade:
              </p>
              <div className="space-y-2">
                {CLEARANCE_TYPES.map(clear => (
                  <label key={clear.value} className="flex items-start gap-2 rounded-md border border-slate-200 p-3 hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={(form.clearanceRequirements || []).includes(clear.value)}
                      onChange={() => toggleArrayItem('clearanceRequirements', clear.value)}
                      className="mt-0.5 rounded border-slate-300 text-indigo-600 ui-focus"
                    />
                    <div>
                      <span className="text-sm font-medium">{clear.label}</span>
                      <p className="text-xs text-slate-500">
                        {clear.value === 'COMPANY' && 'Company must verify student returned all equipment and completed obligations'}
                        {clear.value === 'DEPARTMENT' && 'Department (HOD) must clear student for submission and defense'}
                        {clear.value === 'UNIVERSITY' && 'University coordinator must provide final institutional clearance'}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
