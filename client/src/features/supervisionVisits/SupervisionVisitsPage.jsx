import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listVisits, createVisit } from './api';
import { listMyAssignments } from '../supervisorAssignments/api';
import { useAuthStore } from '../../stores/authStore';
import usePagedList from '../../hooks/usePagedList';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import Button from '../../components/ui/Button';
import Modal from '../../components/ui/Modal';
import { Input, Select, Textarea, Checkbox } from '../../components/ui/Form';
import StatusBadge from '../../components/ui/StatusBadge';
import Badge from '../../components/ui/Badge';
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess } from '../../components/ui/Toast';
import { VISIT_TYPES, humanizeStatus } from '../../constants';

export default function SupervisionVisitsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const isAcademicSupervisor = user?.roles?.includes('ACADEMIC_SUPERVISOR');

  const { data, meta, loading, error, params, setPage, setFilter, refresh } = usePagedList(
    (p) => listVisits(p),
    { defaultParams: { limit: 10 } }
  );

  const [assignments, setAssignments] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (isAcademicSupervisor) {
      listMyAssignments({ limit: 100 })
        .then((body) => setAssignments(body.data || []))
        .catch(() => setAssignments([]));
    }
  }, [isAcademicSupervisor]);

  const create = async () => {
    if (!form.placementId || !form.visitDate || !form.visitType) {
      setErr('Placement, date and visit type are required.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await createVisit({
        placementId: form.placementId,
        visitDate: form.visitDate,
        visitType: form.visitType,
        location: form.location || undefined,
        summary: form.summary || undefined,
        findings: form.findings || undefined,
        recommendations: form.recommendations || undefined,
        studentPresent: Boolean(form.studentPresent),
        companySupervisorPresent: Boolean(form.companySupervisorPresent),
      });
      toastSuccess('Supervision visit recorded');
      setCreateOpen(false);
      setForm({});
      refresh();
    } catch (error) {
      setErr(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Supervision visits"
        subtitle="Site visits and check-ins between academic supervisors and students."
        actions={isAcademicSupervisor ? (
          <Button variant="brand" onClick={() => { setForm({}); setErr(''); setCreateOpen(true); }}>Record visit</Button>
        ) : null}
      />

      <Card className="mb-4">
        <CardBody className="grid gap-3 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end">
          <Select
            label="Visit type"
            className="w-full sm:w-48"
            value={params.visitType || ''}
            onChange={(e) => setFilter({ visitType: e.target.value || undefined })}
          >
            <option value="">All types</option>
            {VISIT_TYPES.map((t) => <option key={t} value={t}>{humanizeStatus(t)}</option>)}
          </Select>
          {params.visitType && (
            <Button variant="ghost" size="sm" className="self-end" onClick={() => setFilter({ visitType: undefined })}>
              Clear filter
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
          title="Visit log"
          subtitle={loading ? 'Loading visits…' : `${meta.total ?? data.length} supervision ${meta.total === 1 ? 'visit' : 'visits'} matching the current filters`}
          action={isAcademicSupervisor ? <Badge tone="blue">Your assignments</Badge> : null}
        />
        <CardBody className="p-0 sm:p-0">
          {loading ? (
            <div className="px-5 py-4"><SkeletonRow rows={6} /></div>
          ) : data.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title="No supervision visits"
                description={params.visitType ? 'No visits match the selected type. Try clearing the filter.' : 'No visits have been recorded yet.'}
              />
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.map((v) => (
                <li key={v.id} className="px-4 py-3.5 transition hover:bg-brand-50/40 sm:px-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={humanizeStatus(v.visitType)} />
                        <span className="text-sm font-semibold text-slate-900">{formatDate(v.visitDate)}</span>
                        {v.location && <span className="text-xs text-slate-500">· {v.location}</span>}
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                        <span>{v.studentPresent ? 'Student present' : 'Student absent'}</span>
                        <span>{v.companySupervisorPresent ? 'Company supervisor present' : 'Company supervisor absent'}</span>
                      </div>
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => navigate(`/placements/${v.placementId}`)}>
                      View placement
                    </Button>
                  </div>
                  {v.summary && <p className="mt-2 line-clamp-2 text-sm text-slate-600">{v.summary}</p>}
                  {v.findings && <p className="mt-1 text-xs text-slate-500"><span className="font-semibold">Findings:</span> {v.findings}</p>}
                  {v.recommendations && <p className="mt-1 text-xs text-slate-500"><span className="font-semibold">Recommendations:</span> {v.recommendations}</p>}
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      <Pagination page={meta.page} totalPages={meta.totalPages} total={meta.total} onPageChange={setPage} />

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Record supervision visit"
        size="md"
        footer={
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</Button>
            <Button variant="brand" onClick={create} loading={busy}>Record visit</Button>
          </div>
        }
      >
        {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{err}</p>}
        <div className="space-y-3">
          <Select label="Placement" required value={form.placementId || ''} onChange={(e) => setForm((f) => ({ ...f, placementId: e.target.value }))}>
            <option value="">Select placement</option>
            {assignments.map((a) => (
              <option key={a.id} value={a.placementId}>
                {a.placement.student?.user?.firstName} {a.placement.student?.user?.lastName} · {a.placement.organization?.name}
              </option>
            ))}
          </Select>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input type="date" label="Visit date" required value={form.visitDate || ''} onChange={(e) => setForm((f) => ({ ...f, visitDate: e.target.value }))} />
            <Select label="Visit type" required value={form.visitType || ''} onChange={(e) => setForm((f) => ({ ...f, visitType: e.target.value }))}>
              <option value="">Select type</option>
              {VISIT_TYPES.map((t) => <option key={t} value={t}>{humanizeStatus(t)}</option>)}
            </Select>
          </div>
          <Input label="Location" value={form.location || ''} onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} />
          <Textarea label="Summary" rows={2} value={form.summary || ''} onChange={(e) => setForm((f) => ({ ...f, summary: e.target.value }))} />
          <Textarea label="Findings" rows={2} value={form.findings || ''} onChange={(e) => setForm((f) => ({ ...f, findings: e.target.value }))} />
          <Textarea label="Recommendations" rows={2} value={form.recommendations || ''} onChange={(e) => setForm((f) => ({ ...f, recommendations: e.target.value }))} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Checkbox label="Student present" checked={form.studentPresent} onChange={(e) => setForm((f) => ({ ...f, studentPresent: e.target.checked }))} />
            <Checkbox label="Company supervisor present" checked={form.companySupervisorPresent} onChange={(e) => setForm((f) => ({ ...f, companySupervisorPresent: e.target.checked }))} />
          </div>
        </div>
      </Modal>
    </div>
  );
}
