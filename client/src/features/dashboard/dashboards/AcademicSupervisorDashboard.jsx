import { useMemo } from 'react';
import { formatDate } from '../../../utils/format';
import { getAttentionAnalytics } from '../../analytics/api';
import { listPlacements } from '../../placements/api';
import { listMyAssignments } from '../../supervisorAssignments/api';
import { listReports } from '../../weeklyReports/api';
import { listProgressReports } from '../../progressReports/api';
import { listEvaluations } from '../../evaluations/api';
import { listVisits } from '../../supervisionVisits/api';
import useDashboardRequests from '../hooks/useDashboardRequests';
import DashboardHeader from '../components/DashboardHeader';
import DashboardStatus from '../components/DashboardStatus';
import MetricGrid from '../components/MetricGrid';
import DashboardSection from '../components/DashboardSection';
import ActionList from '../components/ActionList';
import EntityList from '../components/EntityList';
import AttentionPanel from '../components/AttentionPanel';
import RecentPlacementsTable from '../components/RecentPlacementsTable';
import {
  BookIcon,
  BriefcaseIcon,
  CalendarIcon,
  ChartIcon,
  ClipboardIcon,
  FileIcon,
  UsersIcon,
} from '../components/icons';
import { ROLE_DASHBOARD_LABELS } from '../theme';
import {
  attentionCounts,
  failedEntries,
  listRows,
  listTotal,
  organizationName,
  studentName,
  sumAvailable,
} from '../utils/data';

const SOURCE_LABELS = {
  myAssignments: 'My assignments',
  proposedAssignments: 'Proposed assignments',
  activePlacements: 'Active placements',
  recentPlacements: 'Recent placements',
  attention: 'Attention summary',
  reportsSubmitted: 'Submitted weekly reports',
  reportsCompanyReview: 'Weekly reports in company review',
  recentReports: 'Weekly report queue',
  monthlyReports: 'Monthly reports',
  evaluations: 'Evaluations',
  visits: 'Supervision visits',
};

/** Assigned-student and review workspace for academic supervisors. */
export default function AcademicSupervisorDashboard() {
  const definitions = useMemo(
    () => [
      { key: 'myAssignments', request: () => listMyAssignments({ limit: 8 }) },
      { key: 'proposedAssignments', request: () => listMyAssignments({ status: 'PROPOSED', limit: 8 }) },
      { key: 'activePlacements', request: () => listPlacements({ status: 'ACTIVE', limit: 1 }) },
      { key: 'recentPlacements', request: () => listPlacements({ limit: 8 }) },
      { key: 'attention', request: () => getAttentionAnalytics() },
      { key: 'reportsSubmitted', request: () => listReports({ status: 'SUBMITTED', limit: 1 }) },
      { key: 'reportsCompanyReview', request: () => listReports({ status: 'COMPANY_REVIEW', limit: 1 }) },
      { key: 'recentReports', request: () => listReports({ limit: 8 }) },
      { key: 'monthlyReports', request: () => listProgressReports({ limit: 1 }) },
      { key: 'evaluations', request: () => listEvaluations({ limit: 8 }) },
      { key: 'visits', request: () => listVisits({ limit: 8 }) },
    ],
    []
  );

  const { results, retry, loading } = useDashboardRequests(definitions);
  const errors = failedEntries(results, SOURCE_LABELS);

  const attention = attentionCounts(results.attention);
  const reviewQueue = sumAvailable([
    listTotal(results.reportsSubmitted),
    listTotal(results.reportsCompanyReview),
  ]);
  const assignmentRows = listRows(results.myAssignments);
  const proposedRows = listRows(results.proposedAssignments);
  const reportRows = listRows(results.recentReports);

  const reviewActions = [
    { key: 'assignments', label: 'My assignments', description: 'Approved students assigned to you', to: '/supervisor-assignments/me', count: listTotal(results.myAssignments), icon: <UsersIcon className="h-5 w-5" /> },
    { key: 'proposed', label: 'Assignment review', description: 'Proposed assignments awaiting your response', to: '/supervisor-assignments/me', count: listTotal(results.proposedAssignments), icon: <ClipboardIcon className="h-5 w-5" /> },
    { key: 'activities', label: 'Daily activities', description: 'Logbook entries for assigned students', to: '/daily-activities', icon: <BookIcon className="h-5 w-5" /> },
    { key: 'weekly', label: 'Weekly reports', description: 'Reports in submitted / company review', to: '/weekly-reports', count: reviewQueue, icon: <FileIcon className="h-5 w-5" /> },
    { key: 'monthly', label: 'Monthly reports', description: 'Progress reports for assigned placements', to: '/progress-reports', count: listTotal(results.monthlyReports), icon: <ClipboardIcon className="h-5 w-5" /> },
    { key: 'evaluations', label: 'Evaluations', description: 'Academic evaluation records', to: '/evaluations', count: listTotal(results.evaluations), icon: <ChartIcon className="h-5 w-5" /> },
    { key: 'visits', label: 'Supervision visits', description: 'Recorded placement visits', to: '/supervision-visits', count: listTotal(results.visits), icon: <CalendarIcon className="h-5 w-5" /> },
  ];

  return (
    <div>
      <DashboardHeader
        title="Academic supervision overview"
        subtitle="Assigned students, reporting queues and placement supervision."
        roleLabel={ROLE_DASHBOARD_LABELS.ACADEMIC_SUPERVISOR}
        onRefresh={retry}
        refreshing={loading}
      />
      <DashboardStatus errors={errors} loading={loading} />

      <MetricGrid
        loading={loading}
        columns={6}
        metrics={[
          { label: 'Approved assignments', value: listTotal(results.myAssignments), to: '/supervisor-assignments/me', icon: <UsersIcon className="h-5 w-5" /> },
          { label: 'Active placements', value: listTotal(results.activePlacements), tone: 'green', to: '/placements', icon: <BriefcaseIcon className="h-5 w-5" /> },
          { label: 'Needs attention', value: attention ? attention.total : null, tone: 'amber' },
          { label: 'Report review queue', value: reviewQueue, tone: 'gold', hint: 'Submitted + company review', to: '/weekly-reports' },
          { label: 'Evaluations', value: listTotal(results.evaluations), to: '/evaluations', icon: <ChartIcon className="h-5 w-5" /> },
          { label: 'Supervision visits', value: listTotal(results.visits), to: '/supervision-visits', icon: <CalendarIcon className="h-5 w-5" /> },
        ]}
      />

      <div className="mt-6">
        <AttentionPanel result={results.attention} subtitle="Placements assigned to you via approved assignments" />
      </div>

      <div className="mt-6">
        <DashboardSection title="Review workspace" subtitle="Logbook, reports, evaluations and visits" result={{ loading: false, error: null }}>
          <ActionList items={reviewActions} columns={2} />
        </DashboardSection>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <DashboardSection
          title="Assigned-student overview"
          subtitle="Students on approved assignments"
          result={results.myAssignments}
          isEmpty={assignmentRows.length === 0}
          emptyTitle="No approved assignments"
          emptyDescription="Approved assignments will list the students you supervise here."
        >
          <EntityList
            rows={assignmentRows}
            primary={(row) => studentName(row.placement) || 'Student'}
            secondary={(row) => `${organizationName(row.placement) || 'Organization'} · ${row.placement?.status || 'Placement'}`}
            status="APPROVED"
            to={(row) => `/placements/${row.placementId}`}
          />
        </DashboardSection>

        <DashboardSection
          title="Assignment proposals"
          subtitle="Awaiting your review"
          result={results.proposedAssignments}
          isEmpty={proposedRows.length === 0}
          emptyTitle="No proposals awaiting review"
          emptyDescription="New assignment proposals will appear here."
        >
          <EntityList
            rows={proposedRows}
            primary={(row) => studentName(row.placement) || 'Student'}
            secondary={(row) => `Assigned ${formatDate(row.assignedAt)}`}
            status="PROPOSED"
            to="/supervisor-assignments/me"
          />
        </DashboardSection>
      </div>

      <div className="mt-6">
        <DashboardSection
          title="Weekly report queue"
          subtitle="Latest reports in your scope"
          result={results.recentReports}
          isEmpty={reportRows.length === 0}
          emptyTitle="No weekly reports"
          emptyDescription="Reports submitted by assigned students will appear here."
        >
          <EntityList
            rows={reportRows}
            primary={(row) => `Week ${row.weekNumber ?? '—'} · ${studentName(row.placement) || 'Student'}`}
            secondary={(row) => `Period ending ${formatDate(row.weekEndDate)}`}
            status={(row) => row.status}
            to="/weekly-reports"
          />
        </DashboardSection>
      </div>

      <div className="mt-6">
        <RecentPlacementsTable result={results.recentPlacements} subtitle="Placements of students assigned to you" />
      </div>
    </div>
  );
}
