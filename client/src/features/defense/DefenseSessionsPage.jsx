import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listDefenseSessions, createDefenseSession } from './api';
import { loadAcademicYearOptions } from '../../utils/options';
import { listDepartments } from '../catalogs/api';
import { getUserMe } from '../users/api';
import { useAuthStore } from '../../stores/authStore';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Form';
import StatusBadge from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';
import { DEFENSE_STATUSES } from '../../constants';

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
  const [departments, setDepartments] = useState([]);   // used only by COORDINATOR
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    loadAcademicYearOptions().then(setAcademicYears);

    if (isCoordinator) {
      // Coordinator: load all active departments for the dropdown
      listDepartments({ isActive: true, limit: 200, sortBy: 'name', sortOrder: 'asc' })
        .then((rows) => setDepartments(rows || []));
    } else if (isHod) {
      // HOD: get their own department from /users/me (always accessible to any authenticated user)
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

  return (
    <div>
      <PageHeader
        title="Defense sessions"
        subtitle="Scheduled and completed defense assessments."
        actions={canManage ? <Button onClick={() => { setForm({}); setErr(''); setCreateOpen(true); }}>New session</Button> : null}
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select className="w-44" value={params.status || ''} onChange={(e) => setFilter({ status: e.target.value || undefined })}>
          <option value="">All statuses</option>
          {DEFENSE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        {/* HOD: their department is fixed — no filter needed. Coordinator: full list. */}
        {isCoordinator && (
          <Select className="w-56" value={params.departmentId || ''} onChange={(e) => setFilter({ departmentId: e.target.value || undefined })}>
            <option value="">All departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
        )}
        {isHod && hodDept && (
          <span className="rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-600">
            Department: <strong>{hodDept.name}</strong>
          </span>
        )}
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
            <EmptyState title="No defense sessions" description="No sessions match the current filters." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                    <th className="px-2 py-2 font-medium">Date</th>
                    <th className="px-2 py-2 font-medium">Department</th>
                    <th className="px-2 py-2 font-medium">Location</th>
                    <th className="px-2 py-2 font-medium">Status</th>
                    <th className="px-2 py-2 font-medium">Panel</th>
                    <th className="px-2 py-2 font-medium" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {data.map((s) => (
                    <tr key={s.id} className="cursor-pointer hover:bg-slate-50" onClick={() => navigate(`/defense-sessions/${s.id}`)}>
                      <td className="px-2 py-2.5 font-medium text-slate-800">{formatDateTime(s.defenseDate)}</td>
                      <td className="px-2 py-2.5 text-slate-600">{s.department?.name || '—'}</td>
                      <td className="px-2 py-2.5 text-slate-600">{s.location || '—'}</td>
                      <td className="px-2 py-2.5"><StatusBadge status={s.status} /></td>
                      <td className="px-2 py-2.5 text-slate-600">{s._count?.panelMembers ?? 0}</td>
                      <td className="px-2 py-2.5 text-right text-xs text-indigo-600">Open</td>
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
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={create} loading={busy}>Schedule</Button>
          </div>
        }
      >
        {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
        <div className="space-y-3">
          <Select label="Academic year" required value={form.academicYearId || ''} onChange={(e) => setForm((f) => ({ ...f, academicYearId: e.target.value }))}>
            <option value="">Select academic year</option>
            {academicYears.map((y) => <option key={y.id} value={y.id}>{y.name}</option>)}
          </Select>
          {/* HOD: department is locked to their own — not selectable */}
          {isHod ? (
            <div>
              <p className="mb-1 text-sm font-medium text-slate-700">Department <span className="text-red-500">*</span></p>
              <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800">
                {hodDept?.name ?? 'Loading…'}
              </div>
            </div>
          ) : (
            <Select label="Department" required value={form.departmentId || ''} onChange={(e) => setForm((f) => ({ ...f, departmentId: e.target.value }))}>
              <option value="">Select department</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name} {d.code ? `(${d.code})` : ''}</option>)}
            </Select>
          )}
          <Input type="datetime-local" label="Defense date" required value={form.defenseDate || ''} onChange={(e) => setForm((f) => ({ ...f, defenseDate: e.target.value }))} />
          <Input label="Location" value={form.location || ''} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} />
          <Input type="number" label="Max score" min={0.01} step="0.01" value={form.maxScore || ''} onChange={(e) => setForm((f) => ({ ...f, maxScore: e.target.value }))} />
        </div>
      </Modal>
    </div>
  );
}