import { useMemo } from 'react';
import { PLACEMENT_STATUSES } from '../../../constants';
import { formatDate } from '../../../utils/format';
import {
  getAttentionAnalytics,
  getCompletionAnalytics,
  getPlacementAnalytics,
} from '../../analytics/api';
import { listPlacements } from '../../placements/api';
import { listPlacementRequests } from '../../placementRequests/api';
import { listAssignments } from '../../supervisorAssignments/api';
import { listEvaluations } from '../../evaluations/api';
import useDashboardRequests from '../hooks/useDashboardRequests';
import DashboardHeader from '../components/DashboardHeader';
import DashboardStatus from '../components/DashboardStatus';
import MetricGrid from '../components/MetricGrid';
import DashboardSection from '../components/DashboardSection';
import ActionList from '../components/ActionList';
import EntityList from '../components/EntityList';
import AttentionPanel from '../components/AttentionPanel';
import AnalyticsSection from '../components/AnalyticsSection';
import RecentPlacementsTable from '../components/RecentPlacementsTable';
import {
  BriefcaseIcon,
  ChartIcon,
  ClipboardIcon,
  FileIcon,
  UsersIcon,
} from '../components/icons';
import { ROLE_DASHBOARD_LABELS } from '../theme';
import {
  attentionCounts,
  failedEntries,
  isNumber,
  listRows,
  listTotal,
  organizationName,
  personName,
  placementStatusRows,
  studentName,
  valueOf,
} from '../utils/data';

const SOURCE_LABELS = {
  placementAnalytics: 'Department placement analytics',
  completion: 'Completion analytics',
  attention: 'Attention summary',
  assignments: 'Assignment queue',
  requests: 'Placement requests',
  evaluations: 'Evaluations',
  recentPlacements: 'Recent placements',
};

/**
 * Department-head dashboard. Every fetch is server-scoped to the HOD's own
 * department; no departmentId is supplied by the client for scope.
 */
export default function HodDashboard() {
  const definitions = useMemo(
    () => [
      { key: 'placementAnalytics', request: () => getPlacementAnalytics() },
      { key: 'completion', request: () => getCompletionAnalytics() },
      { key: 'attention', request: () => getAttentionAnalytics() },
      { key: 'assignments', request: () => listAssignments({ status: 'PROPOSED', limit: 8 }) },
      { key: 'requests', request: () => listPlacementRequests({ limit: 8 }) },
      { key: 'evaluations', request: () => listEvaluations({ limit: 8 }) },
      { key: 'recentPlacements', request: () => listPlacements({ limit: 8, sortBy: 'createdAt', sortOrder: 'desc' }) },
    ],
    []
  );

  const { results, retry, loading } = useDashboardRequests(definitions);
  const errors = failedEntries(results, SOURCE_LABELS);

  const placementStats = valueOf(results.placementAnalytics);
  const completion = valueOf(results.completion);
  const attention = attentionCounts(results.attention);
  const assignmentQueue = listTotal(results.assignments);
  const requestRows = listRows(results.requests);
  const evaluationTotal = listTotal(results.evaluations);
  const assignmentRows = listRows(results.assignments);

  const statusRows = placementStatusRows(placementStats?.byStatus, PLACEMENT_STATUSES);
  const managementActions = [
    { key: 'students', label: 'Students', description: 'Students in your department', to: '/students', icon: <UsersIcon className="h-5 w-5" /> },
    { key: 'requests', label: 'Placement requests', description: 'Department request queue', to: '/placement-requests', count: listTotal(results.requests), icon: <FileIcon className="h-5 w-5" /> },
    { key: 'assignments', label: 'Supervisor assignments', description: 'Proposed assignments awaiting review', to: '/supervisor-assignments', count: assignmentQueue, icon: <UsersIcon className="h-5 w-5" /> },
    { key: 'placements', label: 'Placements', description: 'Active and completed department placements', to: '/placements', count: isNumber(placementStats?.total) ? placementStats.total : null, icon: <BriefcaseIcon className="h-5 w-5" /> },
    { key: 'evaluations', label: 'Evaluations', description: 'Assessment records in your department', to: '/evaluations', count: evaluationTotal, icon: <ChartIcon className="h-5 w-5" /> },
    { key: 'config', label: 'Internship configuration', description: 'Reporting policy for your department', to: '/internship-configurations', icon: <ClipboardIcon className="h-5 w-5" /> },
  ];

  return (
    <div>
      <DashboardHeader
        title="Department placement overview"
        subtitle="Your department's placements, workflows and students needing attention."
        roleLabel={ROLE_DASHBOARD_LABELS.HOD}
        onRefresh={retry}
        refreshing={loading}
      />
      <DashboardStatus errors={errors} loading={loading} />

      <MetricGrid
        loading={loading}
        columns={6}
        metrics={[
          { label: 'Department placements', value: isNumber(placementStats?.total) ? placementStats.total : null, to: '/placements', icon: <BriefcaseIcon className="h-5 w-5" /> },
          { label: 'Active', value: isNumber(placementStats?.active) ? placementStats.active : null, tone: 'green', to: '/placements' },
          { label: 'Completed', value: isNumber(placementStats?.completed) ? placementStats.completed : null, tone: 'green', to: '/placements' },
          { label: 'Completion rate', value: isNumber(completion?.completionRate) ? `${completion.completionRate}%` : null, tone: 'gold' },
          { label: 'Needs attention', value: attention ? attention.total : null, tone: 'amber', hint: 'Active placements flagged by policy' },
          { label: 'Assignment queue', value: assignmentQueue, to: '/supervisor-assignments', hint: 'Proposed assignments' },
        ]}
      />

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <AttentionPanel result={results.attention} subtitle="Scoped to your department" />
        <div>
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Department profile</h2>
          <AnalyticsSection
            columns={1}
            charts={[
              {
                key: 'status',
                title: 'Department placements by status',
                subtitle: 'Server-scoped placement analytics',
                data: statusRows,
                result: results.placementAnalytics,
                emptyMessage: 'No department placement data is available.',
              },
            ]}
          />
        </div>
      </div>

      <div className="mt-6">
        <DashboardSection title="Department management" subtitle="Real queues and records from your department" result={{ loading: false, error: null }}>
          <ActionList items={managementActions} columns={2} />
        </DashboardSection>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <DashboardSection
          title="Assignment review queue"
          subtitle="Proposed academic supervisor assignments"
          result={results.assignments}
          isEmpty={assignmentRows.length === 0}
          emptyTitle="No assignments awaiting review"
          emptyDescription="New proposals for your department will appear here."
        >
          <EntityList
            rows={assignmentRows}
            primary={(row) => studentName(row.placement) || 'Student'}
            secondary={(row) => `${organizationName(row.placement) || 'Organization'} · ${formatDate(row.assignedAt)}`}
            status="PROPOSED"
            to={(row) => `/supervisor-assignments/${row.id}`}
          />
        </DashboardSection>

        <DashboardSection
          title="Department placement requests"
          subtitle="Latest requests in your department"
          result={results.requests}
          isEmpty={requestRows.length === 0}
          emptyTitle="No placement requests"
          emptyDescription="Student requests for your department will appear here."
        >
          <EntityList
            rows={requestRows}
            primary={(row) => personName(row.student?.user) || row.student?.studentId || 'Student'}
            secondary={(row) => organizationName(row) || 'Organization'}
            status={(row) => row.status}
            to={(row) => `/placement-requests/${row.id}`}
          />
        </DashboardSection>
      </div>

      <div className="mt-6">
        <RecentPlacementsTable result={results.recentPlacements} subtitle="Placement records in your department" />
      </div>
    </div>
  );
}
