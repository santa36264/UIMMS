import { useMemo } from 'react';
import { humanizeStatus } from '../../../constants';
import { formatDate } from '../../../utils/format';
import { listPlacements } from '../../placements/api';
import { listPlacementRequests } from '../../placementRequests/api';
import { getMyReportingRequirements } from '../../internshipConfigurations/api';
import { getInternshipProgress } from '../../internshipProgress/api';
import { listPlacementDocuments } from '../../documents/api';
import { listEvaluations } from '../../evaluations/api';
import { listFinalResults } from '../../finalResults/api';
import useDashboardRequests from '../hooks/useDashboardRequests';
import DashboardHeader from '../components/DashboardHeader';
import DashboardStatus from '../components/DashboardStatus';
import MetricGrid from '../components/MetricGrid';
import DashboardSection from '../components/DashboardSection';
import ActionList from '../components/ActionList';
import EntityList from '../components/EntityList';
import StudentJourney from '../components/StudentJourney';
import ReportingRequirements from '../components/ReportingRequirements';
import RecentPlacementsTable from '../components/RecentPlacementsTable';
import {
  BookIcon,
  BriefcaseIcon,
  CalendarIcon,
  ChartIcon,
  CheckIcon,
  ClipboardIcon,
  FileIcon,
} from '../components/icons';
import { ROLE_DASHBOARD_LABELS } from '../theme';
import {
  failedEntries,
  isNumber,
  listRows,
  listTotal,
  organizationName,
  valueOf,
} from '../utils/data';

const SOURCE_LABELS = {
  placements: 'My placements',
  requests: 'My placement requests',
  requirements: 'Reporting requirements',
  evaluations: 'My evaluations',
  progress: 'Internship progress',
  documents: 'Placement documents',
  finalResults: 'Final result records',
};

/**
 * Personal internship workspace. Every source is either a session-scoped list
 * or a detail request for a placement returned by the student's own scoped
 * list — no cross-student identifiers are constructed by the client.
 */
export default function StudentDashboard() {
  const definitions = useMemo(
    () => [
      { key: 'placements', request: () => listPlacements({ limit: 8, sortBy: 'createdAt', sortOrder: 'desc' }) },
      { key: 'requests', request: () => listPlacementRequests({ limit: 8 }) },
      { key: 'requirements', request: () => getMyReportingRequirements() },
      { key: 'evaluations', request: () => listEvaluations({ limit: 8 }) },
      { key: 'finalResults', request: () => listFinalResults({ limit: 8 }) },
    ],
    []
  );

  const { results, retry, loading } = useDashboardRequests(definitions);

  const placementRows = listRows(results.placements);
  const placement = useMemo(() => {
    const active = placementRows.find((row) => row.status === 'ACTIVE');
    return active || placementRows[0] || null;
  }, [placementRows]);
  const placementId = placement?.id || null;

  const dependentDefinitions = useMemo(
    () => [
      {
        key: 'progress',
        enabled: Boolean(placementId),
        signature: placementId || 'none',
        request: () => getInternshipProgress(placementId),
      },
      {
        key: 'documents',
        enabled: Boolean(placementId),
        signature: placementId || 'none',
        request: () => listPlacementDocuments(placementId, { limit: 8 }),
      },
    ],
    [placementId]
  );

  const dependent = useDashboardRequests(dependentDefinitions);

  const allResults = { ...results, ...dependent.results };
  const errors = failedEntries(allResults, SOURCE_LABELS);
  const allLoading = loading || dependent.loading;

  const retryFailed = (sourceResults) => () => {
    for (const source of sourceResults) {
      if (source?.error && typeof source.retry === 'function') source.retry();
    }
  };

  const refreshAll = () => {
    retry();
    dependent.retry();
  };

  const progress = valueOf(dependent.results.progress);
  const evaluationRows = listRows(results.evaluations);
  const finalResultRows = listRows(results.finalResults);
  const finalResultTotal = listTotal(results.finalResults);
  const documentRows = listRows(dependent.results.documents);
  const requestRows = listRows(results.requests);
  const evaluationTotal = listTotal(results.evaluations);
  const placementTotal = listTotal(results.placements);

  const placementLabel = results.placements.error
    ? null
    : placement
      ? humanizeStatus(placement.status)
      : 'None yet';

  const metrics = [
    {
      label: 'My placements',
      value: placementTotal,
      to: '/placements',
      icon: <BriefcaseIcon className="h-5 w-5" />,
    },
    {
      label: 'Current placement',
      value: placementLabel,
      tone: placement?.status === 'ACTIVE' ? 'green' : 'navy',
      to: placement ? '/student/my-placement' : undefined,
    },
    {
      label: 'Placement requests',
      value: listTotal(results.requests),
      to: '/placement-requests',
      icon: <FileIcon className="h-5 w-5" />,
    },
    {
      label: 'Logbook entries',
      value: isNumber(progress?.dailyActivities?.total) ? progress.dailyActivities.total : null,
      hint: 'Submitted on your placement',
      to: '/logbook',
      icon: <BookIcon className="h-5 w-5" />,
    },
    {
      label: 'Weekly reports',
      value: isNumber(progress?.weeklyReports?.total) ? progress.weeklyReports.total : null,
      to: '/weekly-reports',
      icon: <CalendarIcon className="h-5 w-5" />,
    },
    {
      label: 'Evaluations',
      value: evaluationTotal,
      tone: 'gold',
      to: '/student/evaluation-status',
      icon: <ChartIcon className="h-5 w-5" />,
    },
  ];

  const journeySources = [
    results.placements,
    dependent.results.progress,
    results.evaluations,
  ];
  const journeyResult = {
    loading: journeySources.some((source) => source?.loading),
    error: journeySources.find((source) => source?.error)?.error || null,
    retry: retryFailed(journeySources),
  };

  const quickActions = [
    { key: 'placement', label: 'My placement', description: 'Details, progress and supervisor', to: '/student/my-placement', icon: <BriefcaseIcon className="h-5 w-5" /> },
    { key: 'requests', label: 'Placement requests', description: 'Your submitted requests', to: '/placement-requests', count: listTotal(results.requests), icon: <FileIcon className="h-5 w-5" /> },
    { key: 'logbook', label: 'Logbook', description: 'Daily activities on your placement', to: '/logbook', icon: <BookIcon className="h-5 w-5" /> },
    { key: 'weekly', label: 'Weekly reports', description: 'Your report history and status', to: '/weekly-reports', icon: <CalendarIcon className="h-5 w-5" /> },
    { key: 'monthly', label: 'Monthly reports', description: 'Progress reports for your placement', to: '/progress-reports', icon: <ClipboardIcon className="h-5 w-5" /> },
    { key: 'documents', label: 'Documents', description: 'Upload and review placement files', to: '/student/documents', icon: <FileIcon className="h-5 w-5" /> },
    { key: 'evaluations', label: 'Evaluation status', description: 'Company, academic and defense evaluations', to: '/student/evaluation-status', count: evaluationTotal, icon: <ChartIcon className="h-5 w-5" /> },
    { key: 'results', label: 'Final results', description: 'Published final result records', to: '/final-results', icon: <CheckIcon className="h-5 w-5" /> },
    { key: 'attendance', label: 'Attendance', description: 'Your attendance record', to: '/attendance', icon: <CalendarIcon className="h-5 w-5" /> },
    { key: 'support', label: 'Support letter', description: 'Generate or download your letter', to: '/student/support-letter', icon: <FileIcon className="h-5 w-5" /> },
  ];

  return (
    <div>
      <DashboardHeader
        title="My internship workspace"
        subtitle="Your placement journey, reporting requirements and personal records."
        roleLabel={ROLE_DASHBOARD_LABELS.STUDENT}
        onRefresh={refreshAll}
        refreshing={allLoading}
      />
      <DashboardStatus errors={errors} loading={allLoading} />

      <MetricGrid metrics={metrics} loading={allLoading} columns={6} />

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <DashboardSection
          title="My journey"
          subtitle="Real placement and progress milestones"
          result={journeyResult}
          isEmpty={!placement}
          emptyTitle="No placement yet"
          emptyDescription="Once a placement is created for you, your journey will appear here."
        >
          <StudentJourney
            placement={placement}
            progress={progress}
            evaluationCount={evaluationTotal}
          />
        </DashboardSection>

        <ReportingRequirements result={results.requirements} />
      </div>

      <div className="mt-6">
        <DashboardSection title="My workspace" subtitle="Personal records and reporting actions" result={{ loading: false, error: null }}>
          <ActionList items={quickActions} columns={2} />
        </DashboardSection>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <DashboardSection
          title="Recent requests"
          subtitle="Latest placement requests you submitted"
          result={results.requests}
          isEmpty={requestRows.length === 0}
          emptyTitle="No placement requests"
          emptyDescription="When you submit a placement request, it will appear here."
        >
          <EntityList
            rows={requestRows}
            primary={(row) => organizationName(row) || 'Placement request'}
            secondary={(row) => `Submitted ${formatDate(row.createdAt || row.submittedAt)}`}
            status={(row) => row.status}
            to={(row) => `/placement-requests/${row.id}`}
          />
        </DashboardSection>

        <DashboardSection
          title="Evaluation status"
          subtitle="Evaluations available for your placement"
          result={results.evaluations}
          isEmpty={evaluationRows.length === 0}
          emptyTitle="No evaluations yet"
          emptyDescription="Evaluation records will appear here after supervisors submit them."
        >
          <EntityList
            rows={evaluationRows}
            primary={(row) => row.evaluationType ? humanizeStatus(row.evaluationType) : 'Evaluation'}
            secondary={(row) => row.template?.name || `Updated ${formatDate(row.updatedAt)}`}
            status={(row) => row.status}
            to="/student/evaluation-status"
          />
        </DashboardSection>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <DashboardSection
          title="Documents"
          subtitle="Files attached to your current placement"
          result={dependent.results.documents}
          isEmpty={documentRows.length === 0}
          emptyTitle="No documents yet"
          emptyDescription="Uploaded placement documents will appear here."
        >
          <EntityList
            rows={documentRows}
            primary={(row) => row.fileName || row.type || 'Document'}
            secondary={(row) => row.type ? humanizeStatus(row.type) : `Updated ${formatDate(row.updatedAt)}`}
            status={(row) => row.status}
            to="/student/documents"
          />
        </DashboardSection>

        <DashboardSection
          title="Final result"
          subtitle={
            finalResultTotal === null
              ? 'Published after evaluations and defense'
              : `${finalResultTotal} published result${finalResultTotal === 1 ? '' : 's'}`
          }
          result={results.finalResults}
          isEmpty={finalResultRows.length === 0}
          emptyTitle="Not calculated yet"
          emptyDescription="Your final result appears once the coordinator publishes it."
        >
          <EntityList
            rows={finalResultRows}
            primary={(row) => row.grade ? `Grade ${row.grade}` : 'Final result'}
            secondary={(row) =>
              isNumber(row.finalScore)
                ? `Final score ${row.finalScore} · ${formatDate(row.publishedAt || row.updatedAt)}`
                : `Updated ${formatDate(row.updatedAt)}`
            }
            status={(row) => row.status}
            to="/student/evaluation-status"
          />
        </DashboardSection>
      </div>

      <div className="mt-6">
        <RecentPlacementsTable
          result={results.placements}
          title="My placements"
          subtitle="Placement records created for you"
          viewAllTo="/placements"
          showStudent={false}
          showDepartment={false}
        />
      </div>
    </div>
  );
}
