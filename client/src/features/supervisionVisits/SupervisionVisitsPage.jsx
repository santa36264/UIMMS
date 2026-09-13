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
import { formatDate } from '../../utils/format';
import { getErrorMessage } from '../../services/api';
import { toastSuccess, toastError } from '../../components/ui/Toast';
import { VISIT_TYPES } from '../../constants';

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
        .then((body) => setAssignments(body.items || []))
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
        actions={isAcademicSupervisor ? <Button onClick={() => { setForm({}); setErr(''); setCreateOpen(true); }}>Record visit</Button> : null}
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Select className="w-44" value={params.visitType || ''} onChange={(e) => setFilter({ visitType: e.target.value || undefined })}>
          <option value="">All types</option>
          {VISIT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </Select>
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
            <EmptyState title="No supervision visits" description="No visits match the current filters." />
          ) : (
            <div className="space-y-3">
              {data.map((v) => (
                <div key={v.id} className="rounded-md border border-slate-100 px-3 py-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={v.visitType} />
                      <span className="text-sm font-medium text-slate-800">{formatDate(v.visitDate)}</span>
                      {v.location && <span className="text-xs text-slate-400">· {v.location}</span>}
                    </div>
                    <Button variant="secondary" size="sm" onClick={() => navigate(`/placements/${v.placementId}`)}>View placement</Button>
                  </div>
                  {v.summary && <p className="mt-1 line-clamp-2 text-sm text-slate-600">{v.summary}</p>}
                </div>
              ))}
            </div>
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
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={busy}>Cancel</Button>
            <Button onClick={create} loading={busy}>Record visit</Button>
          </div>
        }
      >
        {err && <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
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
              {VISIT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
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