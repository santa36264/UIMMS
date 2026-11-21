import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listDefenseSessions, createDefenseSession } from './api';
import { loadAcademicYearOptions } from '../../utils/options';
import { listDepartments } from '../catalogs/api';
import { getUserMe } from '../users/api';
import { useAuthStore } from '../../stores/authStore';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Form';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess } from '../../components/ui/Toast';
import { DEFENSE_STATUSES, humanizeStatus } from '../../constants';

export default function DefenseSessionsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const isCoordinator = user?.roles?.includes('COORDINATOR');
  const isHod = user?.roles?.includes('HOD') && !isCoordinator;
  const canManage = isCoordinator || isHod;

  // hodDept: { id, name } for the current HOD — resolved once on mount
  const [hodDept, setHodDept] = useState(null);

  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listDefenseSessions(p),
    { defaultParams: { limit: 10 } }
  );

  const [academicYears, setAcademicYears] = useState([]);
  const [departments, setDepartments] = useState([]); // used only by COORDINATOR
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    loadAcademicYearOptions().then(setAcademicYears);

    if (isCoordinator) {
      listDepartments({ isActive: true, limit: 200, sortBy: 'name', sortOrder: 'asc' })
        .then((rows) => setDepartments(rows || []));
    } else if (isHod) {
      // HOD's department comes from /users/me and is never selectable.
      getUserMe()
        .then((profile) => {
          const dept = profile?.profile?.hod?.department;
          if (dept) setHodDept({ id: dept.id, name: dept.name });
        })
        .catch(() => {});
    }
  }, [isCoordinator, isHod]);

  const create = async () => {
    // For HOD: departmentId is always their own department — never let them pick another
    const departmentId = isHod ? hodDept?.id : form.departmentId;

    if (!form.academicYearId || !departmentId || !form.defenseDate) {
      setErr('Academic year, department and date are required.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const created = await createDefenseSession({
        academicYearId: form.academicYearId,
        departmentId,
        defenseDate: new Date(form.defenseDate).toISOString(),
        location: form.location || undefined,
        maxScore: form.maxScore ? Number(form.maxScore) : undefined,
      });
      toastSuccess('Defense session scheduled');
      setCreateOpen(false);
      setForm({});
      refresh();
      navigate(`/defense-sessions/${created.id}`);
    } catch (error) {
      setErr(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const hasFilters = Boolean(params.status || params.departmentId);

  return (
    <div>
      <PageHeader
        title="Defense sessions"
        subtitle={canManage
          ? 'Schedule sessions and manage panel assignments and scores.'
          : 'View scheduled and completed defense assessments.'}
        actions={canManage ? (
          <Button variant="brand" onClick={() => { setForm({}); setErr(''); setCreateOpen(true); }}>
            New session
          </Button>
        ) : null}
      />

      <Card className="mb-4">
        <CardHeader
          title="Filters"
          subtitle={isHod ? 'Your department is fixed to your HOD assignment.' : 'Filter sessions by status or department.'}
          action={isHod && hodDept ? <Badge tone="brand">{hodDept.name}</Badge> : null}
        />
        <CardBody className="grid gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end">
          <Select
            label="Status"
            className="w-full"
            value={params.status || ''}
            onChange={(e) => setFilter({ status: e.target.value || undefined })}
          >
            <option value="">All statuses</option>
            {DEFENSE_STATUSES.map((s) => <option key={s} value={s}>{humanizeStatus(s)}</option>)}
          </Select>
          {/* HOD: their department is fixed — no filter needed. Coordinator: full list. */}
          {isCoordinator && (
            <Select
              label="Department"
              className="w-full"
              value={params.departmentId || ''}
              onChange={(e) => setFilter({ departmentId: e.target.value || undefined })}
            >
              <option value="">All departments</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select>
          )}
          {hasFilters && (
            <Button
              variant="ghost"
              size="sm"
              className="self-end"
              onClick={() => setFilter({ status: undefined, departmentId: undefined })}
            >
              Clear filters
            </Button>
          )}
        </CardBody>
      </Card>

      {error && (
        <div className="mb-4">
          <ErrorState message={getErrorMessage(error)} onRetry={() => refresh()} />
        </div>
      )}

      <Card>
        <CardHeader
          title="Scheduled sessions"
          subtitle={loading
            ? 'Loading sessions…'
            : `${meta.total ?? data.length} defense ${meta.total === 1 ? 'session' : 'sessions'} matching the current filters`}
        />
        <CardBody className="p-0 sm:p-0">
          {loading ? (
            <div className="px-5 py-4"><SkeletonRow rows={6} /></div>
          ) : data.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No defense sessions"
                description={hasFilters
                  ? 'No sessions match the current filters.'
                  : canManage
                    ? 'Schedule a session to begin assigning a panel.'
                    : 'No defense sessions are available to you yet.'}
                action={canManage && !hasFilters ? (
                  <Button variant="brand" onClick={() => { setForm({}); setErr(''); setCreateOpen(true); }}>
                    New session
                  </Button>
                ) : null}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th scope="col" className="px-2 py-2 font-medium">Date</th>
                    <th scope="col" className="px-2 py-2 font-medium">Department</th>
                    <th scope="col" className="px-2 py-2 font-medium">Location</th>
                    <th scope="col" className="px-2 py-2 font-medium">Status</th>
                    <th scope="col" className="px-2 py-2 font-medium">Panel</th>
                    <th scope="col" className="px-2 py-2 font-medium"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((s) => (
                    <tr key={s.id} className="transition hover:bg-brand-50/30">
                      <td className="px-2 py-2.5 font-medium text-slate-800">{formatDateTime(s.defenseDate)}</td>
                      <td className="px-2 py-2.5 text-slate-600">{s.department?.name || '—'}</td>
                      <td className="px-2 py-2.5 text-slate-600">{s.location || '—'}</td>
                      <td className="px-2 py-2.5"><StatusBadge status={s.status} /></td>
                      <td className="px-2 py-2.5 tabular-nums text-slate-600">{s._count?.panelMembers ?? 0}</td>
                      <td className="px-2 py-2.5 text-right">
                        <Button variant="brand" size="sm" onClick={() => navigate(`/defense-sessions/${s.id}`)}>
                          Open
                        </Button>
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
        title="New defense session"
        size="md"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="brand" onClick={create} loading={busy}>Schedule session</Button>
          </div>
        }
      >
        {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{err}</p>}
        <div className="space-y-3">
          <Select
            label="Academic year"
            required
            value={form.academicYearId || ''}
            onChange={(e) => setForm((f) => ({ ...f, academicYearId: e.target.value }))}
          >
            <option value="">Select academic year</option>
            {academicYears.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
          </Select>
          {/* HOD: department is locked to their own — not selectable */}
          {isHod ? (
            <div>
              <p className="mb-1 text-sm font-medium text-slate-700">Department <span className="text-red-500" aria-hidden="true">*</span></p>
              <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800">
                {hodDept?.name ?? 'Loading…'}
              </div>
            </div>
          ) : (
            <Select
              label="Department"
              required
              value={form.departmentId || ''}
              onChange={(e) => setForm((f) => ({ ...f, departmentId: e.target.value }))}
            >
              <option value="">Select department</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name} {d.code ? `(${d.code})` : ''}</option>)}
            </Select>
          )}
          <Input
            type="datetime-local"
            label="Defense date"
            required
            value={form.defenseDate || ''}
            onChange={(e) => setForm((f) => ({ ...f, defenseDate: e.target.value }))}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Location" value={form.location || ''} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} />
            <Input
              type="number"
              label="Max score"
              min={0.01}
              step="0.01"
              value={form.maxScore || ''}
              onChange={(e) => setForm((f) => ({ ...f, maxScore: e.target.value }))}
              hint="Optional; leave blank to use the session default."
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
