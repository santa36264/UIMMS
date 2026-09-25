import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import PageHeader from '../components/ui/PageHeader';
import Card, { CardBody } from '../components/ui/Card';
import { CenterSpinner } from '../components/ui/Spinner';
import StatusBadge from '../components/ui/StatusBadge';
import { useAuthStore } from '../stores/authStore';
import { listPlacements } from '../features/placements/api';
import { listOwnPlacements, listOwnStudents } from '../features/companySupervisors/api';
import { listAssignments, listMyAssignments } from '../features/supervisorAssignments/api';
import { listPlacementRequests } from '../features/placementRequests/api';
import { listDefenseSessions } from '../features/defense/api';
import { listEvaluations } from '../features/evaluations/api';
import { listFinalResults } from '../features/finalResults/api';
import { getAttentionAnalytics } from '../features/analytics/api';
import { PLACEMENT_STATUSES } from '../constants';

/** Max limit accepted by the server validator (stage 05: max 100). */
const LIMIT = 100;

const STATUS_DOT = {
  ACTIVE: 'bg-green-500',
  APPROVED: 'bg-emerald-500',
  COMPLETED: 'bg-teal-500',
  DRAFT: 'bg-slate-400',
  REQUESTED: 'bg-blue-500',
  UNDER_REVIEW: 'bg-amber-500',
  LETTER_GENERATED: 'bg-cyan-500',
  COMPANY_ACCEPTED: 'bg-violet-500',
  REJECTED: 'bg-red-500',
  CANCELLED: 'bg-slate-300',
  TRANSFERRED: 'bg-orange-500',
  WITHDRAWN: 'bg-slate-300',
  FAILED: 'bg-red-600',
};

function StatCard({ label, value, onClick, tone = 'text-slate-900', hint }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:shadow-md border-b-indigo-600 border-y-2"
    >
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${tone}`}>{value}</p>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </button>
  );
}

/** Safely extract .data array from a settled Promise.allSettled result. */
function settled(result) {
  return result?.status === 'fulfilled' ? result.value?.data || [] : [];
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const roles = user?.roles || [];

  const isStudent  = roles.includes('STUDENT');
  const isCS       = roles.includes('COMPANY_SUPERVISOR');
  const isAS       = roles.includes('ACADEMIC_SUPERVISOR');
  const isManager  = roles.includes('COORDINATOR') || roles.includes('HOD');

  const [placements,   setPlacements]   = useState([]);
  const [requests,     setRequests]     = useState([]);
  const [assignments,  setAssignments]  = useState([]);
  const [students,     setStudents]     = useState([]);
  const [defense,      setDefense]      = useState([]);
  const [evaluations,  setEvaluations]  = useState([]);
  const [finalResults, setFinalResults] = useState([]);
  const [attention,    setAttention]    = useState(null);
  const [loading,      setLoading]      = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    /**
     * Build an ordered list of labeled fetch tasks so results can be unpacked
     * by name rather than fragile positional indexing.
     */
    const tasks = [];

    // Every role fetches placements (scope is enforced server-side).
    tasks.push({
      key: 'placements',
      promise: isCS
        ? listOwnPlacements({ limit: LIMIT })
        : listPlacements({ limit: LIMIT }),
    });

    // Placement requests — students and managers only.
    if (isStudent || isManager) {
      tasks.push({ key: 'requests', promise: listPlacementRequests({ limit: LIMIT }) });
    }

    // Academic supervisor: own assignments (uses /me endpoint — scoped to their role).
    if (isAS) {
      tasks.push({ key: 'assignments', promise: listMyAssignments({ limit: LIMIT }) });
    }

    // Company supervisor: supervised students.
    if (isCS) {
      tasks.push({ key: 'students', promise: listOwnStudents({ limit: LIMIT }) });
    }

    // Defense sessions — managers only (AS doesn't need them on the dashboard).
    if (isManager) {
      tasks.push({ key: 'defense', promise: listDefenseSessions({ limit: LIMIT }) });
    }

    // Evaluations and final results — managers only.
    if (isManager) {
      tasks.push({ key: 'evaluations',  promise: listEvaluations({ limit: LIMIT }) });
      tasks.push({ key: 'finalResults', promise: listFinalResults({ limit: LIMIT }) });
    }

    // G3 Attention workspace: COORDINATOR / HOD / ACADEMIC_SUPERVISOR only.
    // Scope (department / approved assignment) is derived SERVER-side; no
    // departmentId / supervisorId is ever sent for authorization.
    if (isManager || isAS) {
      tasks.push({ key: 'attention', promise: getAttentionAnalytics() });
    }

    Promise.allSettled(tasks.map((t) => t.promise)).then((results) => {
      if (cancelled) return;

      // Map each result back to its key.
      const map = {};
      tasks.forEach((t, i) => { map[t.key] = results[i]; });

      setPlacements(settled(map.placements));
      setRequests(settled(map.requests));
      setAssignments(settled(map.assignments));
      setStudents(settled(map.students));
      setDefense(settled(map.defense));
      setEvaluations(settled(map.evaluations));
      setFinalResults(settled(map.finalResults));
      setAttention((map.attention?.status === 'fulfilled' ? map.attention.value.data : null) || null);
      setLoading(false);
    });

    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const byStatus = useMemo(() => {
    const map = {};
    for (const p of placements) map[p.status] = (map[p.status] || 0) + 1;
    return PLACEMENT_STATUSES.filter((s) => map[s]).map((s) => ({ status: s, count: map[s] }));
  }, [placements]);

  const evalByStatus = useMemo(() => {
    const map = {};
    for (const e of evaluations) map[e.status] = (map[e.status] || 0) + 1;
    return Object.entries(map).map(([status, count]) => ({ status, count }));
  }, [evaluations]);

  if (loading) return <CenterSpinner message="Loading dashboard…" />;

  const activeCount     = placements.filter((p) => p.status === 'ACTIVE').length;
  const completedCount  = placements.filter((p) => p.status === 'COMPLETED').length;
  const pendingRequests = requests.filter((r) => ['SUBMITTED', 'UNDER_REVIEW'].includes(r.status)).length;
  const link = (to) => () => navigate(to);

  const attentionCards = attention
    ? [
        {
          key: 'noRecentActivity',
          label: 'No recent activity',
          hint: 'Students whose latest daily activity is older than the configured reporting cadence.',
          count: attention.attention?.noRecentActivity?.count || 0,
          tone: 'text-amber-700',
          to: '/daily-activities',
        },
        {
          key: 'pendingReports',
          label: 'Pending reports',
          hint: 'Students with no weekly report that reached a terminal state for the current period.',
          count: attention.attention?.pendingReports?.count || 0,
          tone: 'text-indigo-700',
          to: '/weekly-reports',
        },
        {
          key: 'returnedReports',
          label: 'Returned reports',
          hint: 'Weekly reports returned for correction.',
          count: attention.attention?.returnedReports?.count || 0,
          tone: 'text-red-700',
          to: '/weekly-reports?status=RETURNED',
        },
      ]
    : [];

  return (
    <div>
      <PageHeader
        title={`Welcome, ${user?.firstName || 'there'}`}
        subtitle="Here is an overview of your internship data."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total placements"     value={placements.length}  onClick={link('/placements')} />
        <StatCard label="Active placements"    value={activeCount}        tone="text-green-700"   onClick={link('/placements')} hint="Currently in progress" />
        <StatCard label="Completed placements" value={completedCount}     tone="text-teal-700"    onClick={link('/placements')} />

        {isStudent && (
          <StatCard label="My placement requests" value={requests.length} onClick={link('/placement-requests')} />
        )}
        {isCS && (
          <StatCard label="Supervised students" value={students.length} hint="Students I supervise" />
        )}
        {isAS && (
          <StatCard
            label="My assignments"
            value={assignments.length}
            onClick={link('/supervisor-assignments/me')}
            hint={`${assignments.filter((a) => a.status === 'APPROVED').length} approved`}
          />
        )}
        {isManager && (
          <StatCard label="Pending requests"  value={pendingRequests}     tone="text-amber-700"   onClick={link('/placement-requests')} />
        )}
        {isManager && (
          <StatCard
            label="Defense sessions"
            value={defense.length}
            tone="text-indigo-700"
            onClick={link('/defense-sessions')}
            hint={`${defense.filter((d) => ['SCHEDULED', 'IN_PROGRESS'].includes(d.status)).length} upcoming`}
          />
        )}
        {isManager && (
          <StatCard label="Final results" value={finalResults.length} tone="text-violet-700" onClick={link('/final-results')} />
        )}
      </div>

      {(isManager || isAS) && attentionCards.length > 0 && (
        <div className="mt-6">
          <h3 className="mb-3 text-sm font-semibold text-slate-700">Attention</h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {attentionCards.map((c) => (
              <StatCard key={c.key} label={c.label} value={c.count} tone={c.tone} hint={c.hint} onClick={link(c.to)} />
            ))}
          </div>
          {attention?.notConfigured?.count > 0 && (
            <p className="mt-2 text-xs text-slate-400">
              {attention.notConfigured.count} active placement(s) have no applicable internship configuration — policy-based attention counts exclude them.
            </p>
          )}
        </div>
      )}

      {(byStatus.length > 0 || (isManager && evalByStatus.length > 0)) && (
        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {byStatus.length > 0 && (
            <Card>
              <CardBody>
                <h3 className="mb-3 text-sm font-semibold text-slate-700">Placements by status</h3>
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={byStatus} margin={{ top: 4, right: 8, left: -16, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="status" tick={{ fontSize: 11 }} interval={0} angle={-18} textAnchor="end" height={52} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardBody>
            </Card>
          )}
          {isManager && evalByStatus.length > 0 && (
            <Card>
              <CardBody>
                <h3 className="mb-3 text-sm font-semibold text-slate-700">Evaluations by status</h3>
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={evalByStatus} margin={{ top: 4, right: 8, left: -16, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                    <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardBody>
            </Card>
          )}
        </div>
      )}

      <div className="mt-6">
        <Card>
          <CardBody>
            <h3 className="mb-3 text-sm font-semibold text-slate-700">Recent placements</h3>
            {placements.length === 0 ? (
              <p className="text-sm text-slate-500">No placements to display yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-400">
                      <th className="px-2 py-2 font-medium">Student</th>
                      <th className="px-2 py-2 font-medium">Organization</th>
                      <th className="px-2 py-2 font-medium">Department</th>
                      <th className="px-2 py-2 font-medium">Status</th>
                      <th className="px-2 py-2 font-medium" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {placements.slice(0, 8).map((p) => (
                      <tr
                        key={p.id}
                        className="cursor-pointer hover:bg-slate-50"
                        onClick={() => navigate(`/placements/${p.id}`)}
                      >
                        <td className="px-2 py-2.5 font-medium text-slate-800">
                          {p.student?.user?.firstName} {p.student?.user?.lastName}
                        </td>
                        <td className="px-2 py-2.5 text-slate-600">{p.organization?.name || '—'}</td>
                        <td className="px-2 py-2.5 text-slate-600">{p.department?.name || '—'}</td>
                        <td className="px-2 py-2.5">
                          <span className="inline-flex items-center gap-1.5">
                            <span className={`h-2 w-2 rounded-full ${STATUS_DOT[p.status] || 'bg-slate-300'}`} />
                            <StatusBadge status={p.status} />
                          </span>
                        </td>
                        <td className="px-2 py-2.5 text-right text-xs text-indigo-600">Open</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
