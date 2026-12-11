import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  listCompanySupervisors,
  createCompanySupervisor,
  getOwnProfile,
  listOwnStudents,
  listOwnPlacements,
} from './api';
import { listOrganizations } from '../organizations/api';
import { useAuthStore } from '../../stores/authStore';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import Tabs from '../../components/ui/Tabs';
import { Input, Select, Checkbox } from '../../components/ui/Form';
import StatusBadge from '../../components/ui/StatusBadge';
import { CenterSpinner } from '../../components/ui/Spinner';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';
import ActivationEmailNotice from '../auth/ActivationEmailNotice';

export default function CompanySupervisorsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const isCompanySupervisor = user?.roles?.includes('COMPANY_SUPERVISOR');
  const isManager = user?.roles?.some((r) => ['COORDINATOR', 'HOD'].includes(r));

  if (isCompanySupervisor) {
    return <CompanySupervisorHome onNavigate={(path) => navigate(path)} />;
  }

  return <ManagerCompanies onNavigate={(path) => navigate(path)} />;
}

function CompanySupervisorHome({ onNavigate }) {
  const [profile, setProfile] = useState(null);
  const [tab, setTab] = useState('students');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      setProfile(await getOwnProfile());
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) return <CenterSpinner message="Loading profile…" />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div>
      <PageHeader
        title="My dashboard"
        subtitle="Your company profile, supervised students and associated placements."
      />

      <Card className="mb-4">
        <CardBody className="flex flex-wrap items-center gap-4">
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-slate-800">
              {profile.firstName} {profile.lastName}
            </h2>
            <p className="text-sm text-slate-500">{profile.email}</p>
            <p className="text-sm text-slate-600">{profile.organizationName}{profile.jobTitle ? ` · ${profile.jobTitle}` : ''}</p>
          </div>
          {profile.isActive ? <StatusBadge status="ACTIVE" /> : <StatusBadge status="INACTIVE" />}
        </CardBody>
      </Card>

      <Tabs
        tabs={[
          { key: 'students', label: 'My students' },
          { key: 'placements', label: 'My placements' },
        ]}
        active={tab}
        onChange={setTab}
        ariaLabel="Company supervisor sections"
      />

      {tab === 'students' && <StudentsTab onNavigate={onNavigate} />}
      {tab === 'placements' && <OwnPlacementsTab onNavigate={onNavigate} />}
    </div>
  );
}

function StudentsTab({ onNavigate }) {
  const { data, meta, loading, error, setPage, refresh } = usePagedList(() => listOwnStudents({ limit: 10 }), {
    defaultParams: { limit: 10 },
  });

  return (
    <Card>
      <CardHeader
        title="Students you supervise"
        subtitle={loading ? 'Loading students…' : `${meta.total ?? data.length} student${(meta.total ?? data.length) === 1 ? '' : 's'} found`}
      />
      {error && (
        <div className="px-5 pt-4">
          <ErrorState message={getErrorMessage(error)} onRetry={refresh} />
        </div>
      )}
      <CardBody>
        {loading ? (
          <SkeletonRow rows={6} />
        ) : data.length === 0 ? (
          <EmptyState title="No students" description="You are not supervising any students yet." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Students you supervise</caption>
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <th scope="col" className="px-2 py-2 font-medium">Student</th>
                  <th scope="col" className="px-2 py-2 font-medium">Student ID</th>
                  <th scope="col" className="px-2 py-2 font-medium">Program</th>
                  <th scope="col" className="px-2 py-2 font-medium">Department</th>
                  <th scope="col" className="px-2 py-2 font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {data.map((p) => (
                  <tr key={p.id}>
                    <td className="px-2 py-2.5 font-medium text-slate-800">
                      {p.student.user.firstName} {p.student.user.lastName}
                    </td>
                    <td className="px-2 py-2.5 text-slate-600">{p.student.studentId}</td>
                    <td className="px-2 py-2.5 text-slate-600">{p.student.programName || '—'}</td>
                    <td className="px-2 py-2.5 text-slate-600">{p.student.department?.name || '—'}</td>
                    <td className="px-2 py-2.5 text-right">
                      <Button variant="secondary" size="sm" onClick={() => onNavigate(`/placements/${p.id}`)}>View</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardBody>
      <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPageChange={setPage} />
    </Card>
  );
}

function OwnPlacementsTab({ onNavigate }) {
  const { data, meta, loading, error, setPage, refresh } = usePagedList(() => listOwnPlacements({ limit: 10 }), {
    defaultParams: { limit: 10 },
  });

  return (
    <Card>
      <CardHeader
        title="Your placements"
        subtitle={loading ? 'Loading placements…' : `${meta.total ?? data.length} placement${(meta.total ?? data.length) === 1 ? '' : 's'} found`}
      />
      {error && (
        <div className="px-5 pt-4">
          <ErrorState message={getErrorMessage(error)} onRetry={refresh} />
        </div>
      )}
      <CardBody>
        {loading ? (
          <SkeletonRow rows={6} />
        ) : data.length === 0 ? (
          <EmptyState title="No placements" description="No placements are associated with you yet." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Placements associated with your company profile</caption>
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <th scope="col" className="px-2 py-2 font-medium">Student</th>
                  <th scope="col" className="px-2 py-2 font-medium">Organization</th>
                  <th scope="col" className="px-2 py-2 font-medium">Start</th>
                  <th scope="col" className="px-2 py-2 font-medium">Status</th>
                  <th scope="col" className="px-2 py-2 font-medium"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {data.map((p) => (
                  <tr
                    key={p.id}
                    tabIndex={0}
                    className="cursor-pointer hover:bg-slate-50 focus:outline-none focus-visible:bg-indigo-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
                    onClick={() => onNavigate(`/placements/${p.id}`)}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onNavigate(`/placements/${p.id}`);
                      }
                    }}
                    aria-label={`View placement for ${p.student.user.firstName} ${p.student.user.lastName}`}
                  >
                    <td className="px-2 py-2.5 font-medium text-slate-800">
                      {p.student.user.firstName} {p.student.user.lastName}
                    </td>
                    <td className="px-2 py-2.5 text-slate-600">{p.organization.name}</td>
                    <td className="px-2 py-2.5 text-slate-600">{p.startDate ? formatDateTime(p.startDate) : '—'}</td>
                    <td className="px-2 py-2.5"><StatusBadge status={p.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardBody>
      <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPageChange={setPage} />
    </Card>
  );
}

function ManagerCompanies({ onNavigate }) {
  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listCompanySupervisors(p),
    { defaultParams: { limit: 10 } }
  );

  const [orgOptions, setOrgOptions] = useState([]);
  const [orgLoading, setOrgLoading] = useState(false);
  const [orgLoadError, setOrgLoadError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [createErr, setCreateErr] = useState('');
  const [activationEmailIssue, setActivationEmailIssue] = useState('');

  const loadOrganizationOptions = useCallback(async () => {
    setOrgLoading(true);
    setOrgLoadError('');
    try {
      const body = await listOrganizations({ isActive: true, limit: 100 });
      setOrgOptions(body.data || []);
    } catch (err) {
      setOrgLoadError(getErrorMessage(err));
    } finally {
      setOrgLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrganizationOptions();
  }, [loadOrganizationOptions]);

  const create = async () => {
    if (!form.firstName?.trim() || !form.lastName?.trim() || !form.email?.trim() || !form.organizationId) {
      setCreateErr('First name, last name, email and organization are required.');
      return;
    }
    setBusy(true);
    setCreateErr('');
    try {
      const created = await createCompanySupervisor({
        firstName: form.firstName,
        lastName: form.lastName,
        email: form.email,
        organizationId: form.organizationId,
        jobTitle: form.jobTitle || undefined,
        isPrimary: Boolean(form.isPrimary),
      });
      if (created.activationEmailSent) {
        toastSuccess('Company supervisor created and activation email sent.');
        setActivationEmailIssue('');
      } else {
        setActivationEmailIssue(created.email || form.email.trim());
        toastError('Company supervisor created, but the activation email could not be sent.');
      }
      setCreateOpen(false);
      setForm({});
      refresh();
    } catch (err) {
      setCreateErr(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Company supervisors"
        subtitle="Staff supervising students at partner organizations."
        actions={<Button onClick={() => { setForm({}); setCreateErr(''); setCreateOpen(true); }}>New supervisor</Button>}
      />

      <ActivationEmailNotice
        email={activationEmailIssue}
        accountType="Company supervisor account"
        onSent={() => setActivationEmailIssue('')}
      />

      {error && (
        <div className="mb-4">
          <ErrorState message={getErrorMessage(error)} onRetry={() => refresh()} />
        </div>
      )}

      <Card>
        <CardHeader
          title="Supervisor directory"
          subtitle={loading ? 'Loading supervisors…' : `${meta.total ?? data.length} supervisor${(meta.total ?? data.length) === 1 ? '' : 's'} found`}
        />
        <CardBody>
          {loading ? (
            <SkeletonRow rows={6} />
          ) : data.length === 0 ? (
            <EmptyState title="No company supervisors" description="No supervisors match the current filters." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Company supervisors matching the current filters</caption>
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th scope="col" className="px-2 py-2 font-medium">Name</th>
                    <th scope="col" className="px-2 py-2 font-medium">Email</th>
                    <th scope="col" className="px-2 py-2 font-medium">Organization</th>
                    <th scope="col" className="px-2 py-2 font-medium">Job title</th>
                    <th scope="col" className="px-2 py-2 font-medium">Active</th>
                    <th scope="col" className="px-2 py-2 font-medium"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((s) => (
                    <tr
                      key={s.id}
                      tabIndex={0}
                      className="cursor-pointer hover:bg-slate-50 focus:outline-none focus-visible:bg-indigo-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
                      onClick={() => onNavigate(`/company-supervisors/${s.id}`)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onNavigate(`/company-supervisors/${s.id}`);
                        }
                      }}
                      aria-label={`View supervisor ${s.firstName} ${s.lastName}`}
                    >
                      <td className="px-2 py-2.5 font-medium text-slate-800">{s.firstName} {s.lastName}{s.isPrimary && <span className="ml-1 text-[10px] font-semibold uppercase text-indigo-600">Primary</span>}</td>
                      <td className="px-2 py-2.5 text-slate-600">{s.email}</td>
                      <td className="px-2 py-2.5 text-slate-600">{s.organizationName}</td>
                      <td className="px-2 py-2.5 text-slate-600">{s.jobTitle || '—'}</td>
                      <td className="px-2 py-2.5">{s.isActive ? <StatusBadge status="ACTIVE" /> : <StatusBadge status="INACTIVE" />}</td>
                      <td className="px-2 py-2.5 text-right text-xs text-indigo-600">View</td>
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
        title="New company supervisor"
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={create} loading={busy}>Create</Button>
          </div>
        }
      >
        {createErr && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{createErr}</p>}
        {orgLoadError && (
          <div role="alert" className="mb-3 flex items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <span>Could not load organizations: {orgLoadError}</span>
            <Button variant="secondary" size="sm" onClick={loadOrganizationOptions} loading={orgLoading}>
              Retry
            </Button>
          </div>
        )}
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="First name" required value={form.firstName || ''} onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))} />
            <Input label="Last name" required value={form.lastName || ''} onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))} />
          </div>
          <Input label="Email" type="email" required value={form.email || ''} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
          <Select label="Organization" required disabled={orgLoading || orgOptions.length === 0} value={form.organizationId || ''} onChange={(e) => setForm((f) => ({ ...f, organizationId: e.target.value }))}>
            <option value="">{orgLoading ? 'Loading organizations…' : 'Select organization'}</option>
            {orgOptions.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </Select>
          {!orgLoading && !orgLoadError && orgOptions.length === 0 && (
            <p className="text-sm text-amber-700">Create an active organization before adding a company supervisor.</p>
          )}
          <Input label="Job title" value={form.jobTitle || ''} onChange={(e) => setForm((f) => ({ ...f, jobTitle: e.target.value }))} />
          <Checkbox label="Primary contact" checked={form.isPrimary} onChange={(e) => setForm((f) => ({ ...f, isPrimary: e.target.checked }))} />
          <p className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
            An activation email will be sent to the supervisor. They will use its link to set their own password.
          </p>
        </div>
      </Modal>
    </div>
  );
}