import { useEffect, useMemo, useState } from 'react';
import {
  getPlacementAnalytics,
  getOrganizationAnalytics,
  getSupervisorAnalytics,
  getDepartmentAnalytics,
  getCompletionAnalytics,
  getGradeAnalytics,
} from '../analytics/api';
import { loadDepartmentOptions } from '../../utils/options';
import { useAuthStore } from '../../stores/authStore';
import { PLACEMENT_STATUSES } from '../../constants';
import PageHeader from '../../components/ui/PageHeader';
import Card, { CardBody, CardHeader } from '../../components/ui/Card';
import { Select } from '../../components/ui/Form';
import { ErrorState, EmptyState } from '../../components/ui/EmptyState';
import { SkeletonRow } from '../../components/ui/Skeleton';
import ChartCard from '../../components/charts/ChartCard';
import DonutChart from '../../components/charts/DonutChart';
import BarChart from '../../components/charts/BarChart';
import { getErrorMessage } from '../../services/api';

function KpiCard({ label, value, hint, tone = 'text-slate-900' }) {
  return (
    <Card className="pb-4">
      <CardBody>
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className={`mt-1 text-2xl font-bold ${tone}`}>{value}</p>
        {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
      </CardBody>
    </Card>
  );
}

const SUPERVISOR_COLORS = { company: '#6366f1', academic: '#22c55e' };

/**
 * Coordinator / HOD placement monitoring dashboard (Master Fixation C3).
 * Consumes the analytics endpoints; HOD is department-scoped server-side.
 * The departments chart is global and therefore shown to COORDINATOR only.
 */
export default function MonitoringPage() {
  const user = useAuthStore((s) => s.user);
  const isCoordinator = user?.roles?.includes('COORDINATOR');

  const [departmentId, setDepartmentId] = useState('');
  const [departments, setDepartments] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    loadDepartmentOptions().then((opts) => {
      setDepartments(opts);
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    const dept = isCoordinator ? { departmentId: departmentId || undefined } : {};

    const tasks = [
      getCompletionAnalytics(dept),
      getPlacementAnalytics(dept),
      getOrganizationAnalytics(dept),
      getSupervisorAnalytics(dept),
      getGradeAnalytics(dept),
      isCoordinator ? getDepartmentAnalytics() : Promise.resolve([]),
    ];

    Promise.allSettled(tasks).then(([completion, placement, organizations, supervisors, grades, departs]) => {
      if (cancelled) return;
      if (completion.status === 'rejected') {
        setError(getErrorMessage(completion.reason));
        setLoading(false);
        return;
      }
      setData({
        completion: completion.value || {},
        placement: placement.status === 'fulfilled' ? placement.value || {} : {},
        organizations: organizations.status === 'fulfilled' ? organizations.value || [] : [],
        supervisors: supervisors.status === 'fulfilled' ? supervisors.value || { company: [], academic: [] } : { company: [], academic: [] },
        grades: grades.status === 'fulfilled' ? grades.value : null,
        departments: departs.status === 'fulfilled' ? departs.value || [] : [],
      });
      setLoading(false);
    });

    return () => { cancelled = true; };
  }, [departmentId, isCoordinator, reloadKey]);

  const retry = () => setReloadKey((k) => k + 1);

  const statusChart = useMemo(() => {
    if (!data) return [];
    return PLACEMENT_STATUSES.filter((s) => data.placement.byStatus?.[s] > 0).map((s) => ({
      name: s,
      value: data.placement.byStatus[s],
    }));
  }, [data]);

  if (error) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Placement monitoring"
          subtitle="Aggregated placement analytics and progress."
        />
        <Card><CardBody><ErrorState message={error} onRetry={retry} /></CardBody></Card>
      </div>
    );
  }

  const orgData = (data?.organizations || []).map((o) => ({ name: o.name, value: o.placementCount }));
  const deptData = (data?.departments || []).map((d) => ({ name: d.name, value: d.placementCount }));
  const academicData = (data?.supervisors?.academic || []).map((s) => ({
    name: `${s.user?.firstName} ${s.user?.lastName}`.trim(),
    value: s.assignmentCount,
  }));
  const companyData = (data?.supervisors?.company || []).map((s) => ({
    name: `${s.user?.firstName} ${s.user?.lastName}`.trim(),
    value: s.placementCount,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Placement monitoring"
        subtitle={isCoordinator ? 'Aggregated placement analytics across all departments. Filter by department to focus the view.' : 'Aggregated placement analytics for your department.'}
        actions={
          isCoordinator ? (
            <Select
              className="w-56 !py-1.5 text-sm"
              aria-label="Filter by department"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
            >
              <option value="">All departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </Select>
          ) : null
        }
      />

      {loading ? (
        <div className="space-y-6">
          <Card><CardBody><SkeletonRow rows={4} /></CardBody></Card>
          <Card><CardBody><SkeletonRow rows={4} /></CardBody></Card>
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard label="Total placements" value={data.completion.total ?? data.placement.total ?? 0} />
            <KpiCard label="Active placements" value={data.completion.active ?? data.placement.active ?? 0} tone="text-emerald-700" />
            <KpiCard label="Completed placements" value={data.completion.completed ?? data.placement.completed ?? 0} tone="text-teal-700" />
            <KpiCard
              label="Completion rate"
              value={`${data.completion.completionRate ?? 0}%`}
              tone="text-indigo-700"
              hint={data.placement.avgDurationDays ? `Avg duration ${data.placement.avgDurationDays}d` : 'No duration data'}
            />
          </div>

          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <ChartCard title="Placements by status" subtitle="Breakdown of current placement statuses" hasData={statusChart.length > 0} emptyMessage="No placements yet">
              <DonutChart data={statusChart} colors={['#6366f1', '#22c55e', '#f59e0b', '#ef4444', '#06b6d4', '#a855f7', '#f97316', '#14b8a6', '#64748b']} />
            </ChartCard>

            <ChartCard
              title="Top organizations"
              subtitle="By number of placements (top 20)"
              hasData={orgData.length > 0}
              emptyMessage="No organizations with placements yet"
            >
              <BarChart data={orgData.slice(0, 8)} xKey="name" series={[{ key: 'value', color: '#6366f1' }]} />
            </ChartCard>

            <ChartCard
              title="Academic supervisors"
              subtitle="Approved assignment load (top 20)"
              hasData={academicData.length > 0}
              emptyMessage="No approved supervisor assignments yet"
            >
              <BarChart data={academicData.slice(0, 8)} xKey="name" series={[{ key: 'value', color: '#22c55e' }]} />
            </ChartCard>

            <ChartCard
              title="Company supervisors"
              subtitle="Supervised placements (top 20)"
              hasData={companyData.length > 0}
              emptyMessage="No company supervisor placements yet"
            >
              <BarChart data={companyData.slice(0, 8)} xKey="name" series={[{ key: 'value', color: '#06b6d4' }]} />
            </ChartCard>

            {isCoordinator && (
              <ChartCard
                title="Placements by department"
                subtitle="Active departments by placement count"
                hasData={deptData.length > 0}
                emptyMessage="No department placements yet"
              >
                <BarChart data={deptData.slice(0, 8)} xKey="name" series={[{ key: 'value', color: '#f59e0b' }]} />
              </ChartCard>
            )}

            {data.grades ? (
              <Card>
                <CardHeader title="Final grades" subtitle="Distribution across final results (config-driven pass rate)" />
                <CardBody>
                  {data.grades.total === 0 ? (
                    <EmptyState title="No final grades yet" description="Calculated final results will appear here." />
                  ) : (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                      <KpiCard label="Results" value={data.grades.total} />
                      <KpiCard label="Average" value={data.grades.average ?? '—'} />
                      <KpiCard label="Min / Max" value={`${data.grades.min ?? '—'} / ${data.grades.max ?? '—'}`} />
                      <KpiCard label="Pass rate" value={data.grades.passRate !== null && data.grades.passRate !== undefined ? `${data.grades.passRate}%` : '—'} tone={data.grades.passRate !== null && data.grades.passRate !== undefined ? 'text-emerald-700' : 'text-slate-400'} hint={data.grades.passRate === null ? 'No active grade configuration' : undefined} />
                    </div>
                  )}
                </CardBody>
              </Card>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}