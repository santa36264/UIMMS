import { useMemo } from 'react';
import { PLACEMENT_STATUSES } from '../../../constants';
import {
  getCompletionAnalytics,
  getOrganizationAnalytics,
  getPlacementAnalytics,
} from '../../analytics/api';
import { listPlacements } from '../../placements/api';
import { listPlacementRequests } from '../../placementRequests/api';
import { listAcceptanceSubmissions } from '../../acceptance/api';
import { listAssignments } from '../../supervisorAssignments/api';
import { listDefenseSessions } from '../../defense/api';
import { listEvaluations } from '../../evaluations/api';
import { listImportJobs } from '../../imports/api';
import useDashboardRequests from '../hooks/useDashboardRequests';
import DashboardHeader from '../components/DashboardHeader';
import DashboardStatus from '../components/DashboardStatus';
import MetricGrid from '../components/MetricGrid';
import DashboardSection from '../components/DashboardSection';
import ActionList from '../components/ActionList';
import AnalyticsSection from '../components/AnalyticsSection';
import RecentPlacementsTable from '../components/RecentPlacementsTable';
import {
  BriefcaseIcon,
  CalendarIcon,
  ChartIcon,
  CheckIcon,
  ClipboardIcon,
  FileIcon,
  UsersIcon,
} from '../components/icons';
import { ROLE_DASHBOARD_LABELS } from '../theme';
import {
  failedEntries,
  isNumber,
  listRows,
  listTotal,
  placementStatusRows,
  sumAvailable,
  valueOf,
} from '../utils/data';

const SOURCE_LABELS = {
  placementAnalytics: 'Placement analytics',
  organizations: 'Organization analytics',
  completion: 'Completion analytics',
  requestsSubmitted: 'Submitted requests',
  requestsUnderReview: 'Requests under review',
  acceptances: 'Acceptance submissions',
  assignments: 'Supervisor assignments',
  defense: 'Defense sessions',
  evaluations: 'Evaluations',
  imports: 'Import jobs',
  recentPlacements: 'Recent placements',
};

/** University-wide operations dashboard. All scope comes from the session. */
export default function CoordinatorDashboard() {
  const definitions = useMemo(
    () => [
      { key: 'placementAnalytics', request: () => getPlacementAnalytics() },
      { key: 'organizations', request: () => getOrganizationAnalytics() },
      { key: 'completion', request: () => getCompletionAnalytics() },
      { key: 'requestsSubmitted', request: () => listPlacementRequests({ status: 'SUBMITTED', limit: 1 }) },
      { key: 'requestsUnderReview', request: () => listPlacementRequests({ status: 'UNDER_REVIEW', limit: 1 }) },
      { key: 'acceptances', request: () => listAcceptanceSubmissions({ limit: 8 }) },
      { key: 'assignments', request: () => listAssignments({ status: 'PROPOSED', limit: 8 }) },
      { key: 'defense', request: () => listDefenseSessions({ limit: 8 }) },
      { key: 'evaluations', request: () => listEvaluations({ limit: 8 }) },
      { key: 'imports', request: () => listImportJobs({ limit: 8 }) },
      { key: 'recentPlacements', request: () => listPlacements({ limit: 8, sortBy: 'createdAt', sortOrder: 'desc' }) },
    ],
    []
  );

  const { results, retry, loading } = useDashboardRequests(definitions);
  const errors = failedEntries(results, SOURCE_LABELS);

  const placementStats = valueOf(results.placementAnalytics);
  const completion = valueOf(results.completion);
  const organizations = listRows(results.organizations);
  const pendingRequests = sumAvailable([
    listTotal(results.requestsSubmitted),
    listTotal(results.requestsUnderReview),
  ]);
  const acceptanceTotal = listTotal(results.acceptances);
  const assignmentQueue = listTotal(results.assignments);
  const defenseTotal = listTotal(results.defense);
  const evaluationTotal = listTotal(results.evaluations);
  const importTotal = listTotal(results.imports);

  const completionRate = isNumber(completion?.completionRate) ? `${completion.completionRate}%` : null;
  const statusRows = placementStatusRows(placementStats?.byStatus, PLACEMENT_STATUSES);
  const organizationRows = organizations
    .map((org) => ({ name: org.name || 'Unnamed', value: org.placementCount }))
    .filter((row) => isNumber(row.value) && row.value > 0)
    .slice(0, 8);
  const completionRows = (() => {
    if (!isNumber(completion?.total) || !isNumber(completion?.completed) || !isNumber(completion?.active)) return [];
    const other = Math.max(completion.total - completion.completed - completion.active, 0);
    return [
      { name: 'Completed', value: completion.completed },
      { name: 'Active', value: completion.active },
      { name: 'Other', value: other },
    ].filter((row) => row.value > 0);
  })();

  const metrics = [
    { label: 'Total placements', value: isNumber(placementStats?.total) ? placementStats.total : null, hint: 'University-wide', to: '/placements', icon: <BriefcaseIcon className="h-5 w-5" /> },
    { label: 'Active placements', value: isNumber(placementStats?.active) ? placementStats.active : null, tone: 'green', to: '/placements' },
    { label: 'Completed placements', value: isNumber(placementStats?.completed) ? placementStats.completed : null, tone: 'green', to: '/placements' },
    { label: 'Pending requests', value: pendingRequests, hint: 'Submitted + under review', tone: 'gold', to: '/placement-requests', icon: <FileIcon className="h-5 w-5" /> },
    { label: 'Acceptance submissions', value: acceptanceTotal, to: '/acceptance-submissions', icon: <CheckIcon className="h-5 w-5" /> },
    { label: 'Completion rate', value: completionRate, tone: 'navy', hint: 'Completed / all placements' },
  ];

  const operations = [
    { key: 'requests', label: 'Placement requests', description: 'Review submitted and under-review requests', to: '/placement-requests', count: pendingRequests, icon: <FileIcon className="h-5 w-5" /> },
    { key: 'acceptances', label: 'Acceptance submissions', description: 'Verify company acceptance letters', to: '/acceptance-submissions', count: acceptanceTotal, icon: <CheckIcon className="h-5 w-5" /> },
    { key: 'assignments', label: 'Supervisor assignments', description: 'Proposed academic supervisor assignments', to: '/supervisor-assignments', count: assignmentQueue, icon: <UsersIcon className="h-5 w-5" /> },
    { key: 'clearance', label: 'Clearance', description: 'Open a placement record to review clearance items', to: '/placements', icon: <ClipboardIcon className="h-5 w-5" /> },
    { key: 'defense', label: 'Defense sessions', description: 'Schedule and monitor defense sittings', to: '/defense-sessions', count: defenseTotal, icon: <CalendarIcon className="h-5 w-5" /> },
    { key: 'evaluations', label: 'Evaluations', description: 'Company, academic and defense evaluations', to: '/evaluations', count: evaluationTotal, icon: <ChartIcon className="h-5 w-5" /> },
    { key: 'imports', label: 'Bulk import', description: 'Recent student and staff import jobs', to: '/imports', count: importTotal, icon: <UsersIcon className="h-5 w-5" /> },
  ];

  return (
    <div>
      <DashboardHeader
        title="University placement overview"
        subtitle="Operations, reporting pipeline and placement performance across all departments."
        roleLabel={ROLE_DASHBOARD_LABELS.COORDINATOR}
        onRefresh={retry}
        refreshing={loading}
      />
      <DashboardStatus errors={errors} loading={loading} />

      <MetricGrid metrics={metrics} loading={loading} columns={6} />

      <div className="mt-6">
        <DashboardSection
          title="Operations center"
          subtitle="Queues and workflows that need coordinator attention"
          result={{ loading: false, error: null }}
        >
          <ActionList items={operations} columns={2} />
        </DashboardSection>
      </div>

      <div className="mt-6">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">University analytics</h2>
        <AnalyticsSection
          charts={[
            {
              key: 'status',
              title: 'Placements by status',
              subtitle: 'Server-provided status distribution',
              data: statusRows,
              result: results.placementAnalytics,
              emptyMessage: 'No placement status data is available.',
            },
            {
              key: 'organizations',
              title: 'Top organizations',
              subtitle: 'Organizations with the most placements',
              data: organizationRows,
              result: results.organizations,
              emptyMessage: 'No organization placement data is available.',
            },
            {
              key: 'completion',
              title: 'Completion mix',
              subtitle: 'Completed, active and other placements',
              type: 'donut',
              data: completionRows,
              result: results.completion,
              centerLabel: completion?.total ?? undefined,
              emptyMessage: 'No completion analytics are available.',
            },
          ]}
        />
      </div>

      <div className="mt-6">
        <RecentPlacementsTable result={results.recentPlacements} />
      </div>
    </div>
  );
}
