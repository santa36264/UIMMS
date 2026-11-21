import { useMemo } from 'react';
import { formatDate } from '../../../utils/format';
import {
  getOwnProfile,
  listOwnPlacements,
  listOwnStudents,
} from '../../companySupervisors/api';
import { listReports } from '../../weeklyReports/api';
import { listAttendance } from '../../attendance/api';
import { listEvaluations } from '../../evaluations/api';
import useDashboardRequests from '../hooks/useDashboardRequests';
import DashboardHeader from '../components/DashboardHeader';
import DashboardStatus from '../components/DashboardStatus';
import MetricGrid from '../components/MetricGrid';
import DashboardSection from '../components/DashboardSection';
import ActionList from '../components/ActionList';
import EntityList from '../components/EntityList';
import RecentPlacementsTable from '../components/RecentPlacementsTable';
import {
  BookIcon,
  BriefcaseIcon,
  CalendarIcon,
  ChartIcon,
  FileIcon,
  UsersIcon,
} from '../components/icons';
import { ROLE_DASHBOARD_LABELS } from '../theme';
import {
  failedEntries,
  listRows,
  listTotal,
  personName,
  studentName,
  sumAvailable,
  valueOf,
} from '../utils/data';

const SOURCE_LABELS = {
  profile: 'Company supervisor profile',
  ownStudents: 'My students',
  ownPlacements: 'My placements',
  activePlacements: 'Active placements',
  reportsSubmitted: 'Submitted weekly reports',
  reportsCompanyReview: 'Weekly reports in company review',
  recentReports: 'Recent weekly reports',
  attendance: 'Attendance records',
  evaluations: 'Evaluations',
};

/** Organization-scoped workspace; all data comes from /me or role-scoped lists. */
export default function CompanySupervisorDashboard() {
  const definitions = useMemo(
    () => [
      { key: 'profile', request: () => getOwnProfile() },
      { key: 'ownStudents', request: () => listOwnStudents({ limit: 8 }) },
      { key: 'ownPlacements', request: () => listOwnPlacements({ limit: 8 }) },
      { key: 'activePlacements', request: () => listOwnPlacements({ status: 'ACTIVE', limit: 1 }) },
      { key: 'reportsSubmitted', request: () => listReports({ status: 'SUBMITTED', limit: 1 }) },
      { key: 'reportsCompanyReview', request: () => listReports({ status: 'COMPANY_REVIEW', limit: 1 }) },
      { key: 'recentReports', request: () => listReports({ limit: 8 }) },
      { key: 'attendance', request: () => listAttendance({ limit: 1 }) },
      { key: 'evaluations', request: () => listEvaluations({ limit: 8 }) },
    ],
    []
  );

  const { results, retry, loading } = useDashboardRequests(definitions);
  const errors = failedEntries(results, SOURCE_LABELS);

  const profile = valueOf(results.profile);
  const reviewQueue = sumAvailable([
    listTotal(results.reportsSubmitted),
    listTotal(results.reportsCompanyReview),
  ]);
  const studentRows = listRows(results.ownStudents);
  const reportRows = listRows(results.recentReports);
  const organizationName = profile?.organization?.name || listRows(results.ownPlacements)[0]?.organization?.name || null;

  const workspaceActions = [
    { key: 'students', label: 'My students', description: 'Interns in your organization', to: '/company-supervisors/me', count: listTotal(results.ownStudents), icon: <UsersIcon className="h-5 w-5" /> },
    { key: 'reports', label: 'Weekly reports', description: 'Reports awaiting company review', to: '/weekly-reports', count: reviewQueue, icon: <FileIcon className="h-5 w-5" /> },
    { key: 'activities', label: 'Daily activities', description: 'Logbook entries in your organization', to: '/daily-activities', icon: <BookIcon className="h-5 w-5" /> },
    { key: 'attendance', label: 'Attendance', description: 'Attendance records for your interns', to: '/attendance', count: listTotal(results.attendance), icon: <CalendarIcon className="h-5 w-5" /> },
    { key: 'evaluations', label: 'Evaluations', description: 'Company evaluation records', to: '/evaluations', count: listTotal(results.evaluations), icon: <ChartIcon className="h-5 w-5" /> },
    { key: 'placements', label: 'Placements', description: 'Organization placement records', to: '/placements', count: listTotal(results.ownPlacements), icon: <BriefcaseIcon className="h-5 w-5" /> },
  ];

  return (
    <div>
      <DashboardHeader
        title="Company supervision overview"
        subtitle={
          organizationName
            ? `Interns, placements and reviews for ${organizationName}.`
            : 'Interns, placements and reviews within your organization.'
        }
        roleLabel={ROLE_DASHBOARD_LABELS.COMPANY_SUPERVISOR}
        onRefresh={retry}
        refreshing={loading}
      />
      <DashboardStatus errors={errors} loading={loading} />

      <MetricGrid
        loading={loading}
        columns={6}
        metrics={[
          { label: 'Assigned interns', value: listTotal(results.ownStudents), to: '/company-supervisors/me', icon: <UsersIcon className="h-5 w-5" /> },
          { label: 'Active placements', value: listTotal(results.activePlacements), tone: 'green', to: '/placements', icon: <BriefcaseIcon className="h-5 w-5" /> },
          { label: 'Reports awaiting review', value: reviewQueue, tone: 'gold', to: '/weekly-reports' },
          { label: 'Attendance records', value: listTotal(results.attendance), to: '/attendance', icon: <CalendarIcon className="h-5 w-5" /> },
          { label: 'Evaluations', value: listTotal(results.evaluations), to: '/evaluations', icon: <ChartIcon className="h-5 w-5" /> },
          { label: 'All placements', value: listTotal(results.ownPlacements), to: '/placements' },
        ]}
      />

      <div className="mt-6">
        <DashboardSection title="Operational workspace" subtitle="Everything you need to supervise your interns" result={{ loading: false, error: null }}>
          <ActionList items={workspaceActions} columns={2} />
        </DashboardSection>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <DashboardSection
          title="Intern overview"
          subtitle="Students on placements in your organization"
          result={results.ownStudents}
          isEmpty={studentRows.length === 0}
          emptyTitle="No interns assigned"
          emptyDescription="Students placed with your organization will appear here."
        >
          <EntityList
            rows={studentRows}
            primary={(row) => personName(row.student?.user) || row.student?.studentId || 'Student'}
            secondary={(row) => `${row.student?.programName || 'Programme'} · ${formatDate(row.createdAt)}`}
            to={(row) => `/placements/${row.id}`}
          />
        </DashboardSection>

        <DashboardSection
          title="Weekly report review"
          subtitle="Latest reports submitted in your organization"
          result={results.recentReports}
          isEmpty={reportRows.length === 0}
          emptyTitle="No weekly reports"
          emptyDescription="Reports from your interns will appear here."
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
        <RecentPlacementsTable
          result={results.ownPlacements}
          title="Organization placements"
          subtitle="Placement records within your organization"
        />
      </div>
    </div>
  );
}
