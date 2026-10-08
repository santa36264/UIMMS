import { createBrowserRouter, Navigate } from 'react-router-dom';
import MainLayout from '../layouts/MainLayout.jsx';
import AuthLayout from '../layouts/AuthLayout.jsx';
import LoginPage from '../pages/LoginPage.jsx';
import ForgotPasswordPage from '../pages/ForgotPasswordPage.jsx';
import ResetPasswordPage from '../pages/ResetPasswordPage.jsx';
import ActivateAccountPage from '../pages/ActivateAccountPage.jsx';
import ChangePasswordPage from '../pages/ChangePasswordPage.jsx';
import VerifyPage from '../pages/VerifyPage.jsx';
import DashboardPage from '../pages/DashboardPage.jsx';
import ProfilePage from '../pages/ProfilePage.jsx';
import NotificationsPage from '../pages/NotificationsPage.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';
import { RequireAuth, RequireRole, PublicOnly } from './guards.jsx';

import PlacementsPage from '../features/placements/PlacementsPage.jsx';
import PlacementDetailPage from '../features/placements/PlacementDetailPage.jsx';
import CreatePlacementFromRequestPage from '../features/placements/CreatePlacementFromRequestPage.jsx';
import PlacementRequestsPage from '../features/placementRequests/PlacementRequestsPage.jsx';
import PlacementRequestDetailPage from '../features/placementRequests/PlacementRequestDetailPage.jsx';
import OrganizationsPage from '../features/organizations/OrganizationsPage.jsx';
import OrganizationDetailPage from '../features/organizations/OrganizationDetailPage.jsx';
import CompanySupervisorsPage from '../features/companySupervisors/CompanySupervisorsPage.jsx';
import CompanySupervisorDetailPage from '../features/companySupervisors/CompanySupervisorDetailPage.jsx';
import SupervisorAssignmentsPage from '../features/supervisorAssignments/SupervisorAssignmentsPage.jsx';
import SupervisorAssignmentDetailPage from '../features/supervisorAssignments/SupervisorAssignmentDetailPage.jsx';
import MyAssignmentsPage from '../features/supervisorAssignments/MyAssignmentsPage.jsx';
import HodProfilesPage from '../features/hodProfiles/HodProfilesPage.jsx';
import LogbookPage from '../features/dailyActivities/LogbookPage.jsx';
import DailyActivitiesPage from '../features/dailyActivities/DailyActivitiesPage.jsx';
import WeeklyReportsPage from '../features/weeklyReports/WeeklyReportsPage.jsx';
import SupervisionVisitsPage from '../features/supervisionVisits/SupervisionVisitsPage.jsx';
import AttendancePage from '../features/attendance/AttendancePage.jsx';
import EvaluationsPage from '../features/evaluations/EvaluationsPage.jsx';
import EvaluationDetailPage from '../features/evaluations/EvaluationDetailPage.jsx';
import AcceptanceSubmissionsPage from '../features/acceptance/AcceptanceSubmissionsPage.jsx';
import DefenseSessionsPage from '../features/defense/DefenseSessionsPage.jsx';
import DefenseSessionDetailPage from '../features/defense/DefenseSessionDetailPage.jsx';
import FinalResultsPage from '../features/finalResults/FinalResultsPage.jsx';
import FinalResultDetailPage from '../features/finalResults/FinalResultDetailPage.jsx';

import MonitoringPage from '../features/monitoring/MonitoringPage.jsx';
import GradeConfigurationsPage from '../features/gradeConfigurations/GradeConfigurationsPage.jsx';
import AuditLogsPage from '../features/auditLogs/AuditLogsPage.jsx';
import DepartmentsPage from '../features/departments/DepartmentsPage.jsx';
import ImportPage from '../features/imports/ImportPage.jsx';
import ProgressReportsPage from '../features/progressReports/ProgressReportsPage.jsx';
import ClearancePage from '../features/clearance/ClearancePage.jsx';
import BrandingConfigPage from '../features/brandingConfig/BrandingConfigPage.jsx';
import InternshipConfigurationsPage from '../features/internshipConfigurations/InternshipConfigurationsPage.jsx';

import MyPlacementPage from '../features/student/MyPlacementPage.jsx';
import SupportLetterPage from '../features/student/SupportLetterPage.jsx';
import EvaluationStatusPage from '../features/student/EvaluationStatusPage.jsx';
import FinalReportPage from '../features/student/FinalReportPage.jsx';
import DocumentsPage from '../features/student/DocumentsPage.jsx';

import CompanyEvaluationTokenPage from '../features/publicEvaluation/CompanyEvaluationTokenPage.jsx';
import OpportunitiesPage from '../features/opportunities/OpportunitiesPage.jsx';
import StudentsPage from '../features/students/StudentsPage.jsx';
import AcademicSupervisorsPage from '../features/academicSupervisors/AcademicSupervisorsPage.jsx';

const PLACEMENT_ROLES = ['STUDENT', 'COORDINATOR', 'HOD', 'COMPANY_SUPERVISOR', 'ACADEMIC_SUPERVISOR'];
const REQUEST_ROLES = ['STUDENT', 'COORDINATOR', 'HOD'];
const MANAGER_ROLES = ['COORDINATOR', 'HOD'];
const REVIEW_ROLES = ['COMPANY_SUPERVISOR', 'ACADEMIC_SUPERVISOR', 'COORDINATOR', 'HOD'];
const DEFENSE_ROLES = ['COORDINATOR', 'HOD', 'ACADEMIC_SUPERVISOR'];

const router = createBrowserRouter(
  [
    {
      path: '/',
      element: <Navigate to="/dashboard" replace />,
    },
    {
      element: <AuthLayout />,
      children: [
        {
          path: '/login',
          element: <PublicOnly><LoginPage /></PublicOnly>,
        },
        {
          path: '/forgot-password',
          element: <PublicOnly><ForgotPasswordPage /></PublicOnly>,
        },
        {
          path: '/reset-password',
          element: <PublicOnly><ResetPasswordPage /></PublicOnly>,
        },
        {
          path: '/auth/activate/:token',
          element: <PublicOnly><ActivateAccountPage /></PublicOnly>,
        },
      ],
    },
    // Standalone public page: renders its own BrandShell, so it must not be a
    // child of AuthLayout.
    {
      path: '/verify',
      element: <PublicOnly><VerifyPage /></PublicOnly>,
    },
    {
      path: '/verify/:code',
      element: <PublicOnly><VerifyPage /></PublicOnly>,
    },
  {
    element: <RequireAuth><MainLayout /></RequireAuth>,
    children: [
      { path: '/dashboard', element: <DashboardPage /> },
      { path: '/profile', element: <ProfilePage /> },
      { path: '/change-password', element: <ChangePasswordPage /> },
      { path: '/notifications', element: <NotificationsPage /> },

      {
        path: '/placement-requests',
        element: <RequireRole roles={REQUEST_ROLES}><PlacementRequestsPage /></RequireRole>,
      },
      {
        path: '/placement-requests/:id',
        element: <RequireRole roles={REQUEST_ROLES}><PlacementRequestDetailPage /></RequireRole>,
      },

      { path: '/placements', element: <RequireRole roles={PLACEMENT_ROLES}><PlacementsPage /></RequireRole> },
      {
        path: '/placements/create-from-request',
        element: <RequireRole roles={['COORDINATOR', 'HOD']}><CreatePlacementFromRequestPage /></RequireRole>,
      },
      { path: '/placements/:id', element: <RequireRole roles={PLACEMENT_ROLES}><PlacementDetailPage /></RequireRole> },

      {
        path: '/acceptance-submissions',
        element: <RequireRole roles={['COORDINATOR']}><AcceptanceSubmissionsPage /></RequireRole>,
      },

      { path: '/organizations', element: <RequireRole roles={MANAGER_ROLES}><OrganizationsPage /></RequireRole> },
      { path: '/organizations/:id', element: <RequireRole roles={MANAGER_ROLES}><OrganizationDetailPage /></RequireRole> },

      { path: '/company-supervisors', element: <RequireRole roles={MANAGER_ROLES}><CompanySupervisorsPage /></RequireRole> },
      { path: '/company-supervisors/me', element: <RequireRole roles={['COMPANY_SUPERVISOR']}><CompanySupervisorsPage /></RequireRole> },
      { path: '/company-supervisors/:id', element: <RequireRole roles={MANAGER_ROLES}><CompanySupervisorDetailPage /></RequireRole> },

      { path: '/supervisor-assignments', element: <RequireRole roles={MANAGER_ROLES}><SupervisorAssignmentsPage /></RequireRole> },
      { path: '/supervisor-assignments/me', element: <RequireRole roles={['ACADEMIC_SUPERVISOR']}><MyAssignmentsPage /></RequireRole> },
      { path: '/supervisor-assignments/:id', element: <RequireRole roles={MANAGER_ROLES}><SupervisorAssignmentDetailPage /></RequireRole> },

      { path: '/hod-profiles', element: <RequireRole roles={['COORDINATOR']}><HodProfilesPage /></RequireRole> },

      { path: '/academic-advisors', element: <RequireRole roles={['COORDINATOR', 'HOD']}><AcademicSupervisorsPage /></RequireRole> },

      { path: '/logbook', element: <RequireRole roles={['STUDENT']}><LogbookPage /></RequireRole> },
      { path: '/daily-activities', element: <RequireRole roles={['COMPANY_SUPERVISOR', 'ACADEMIC_SUPERVISOR', 'COORDINATOR', 'HOD']}><DailyActivitiesPage /></RequireRole> },
      { path: '/weekly-reports', element: <RequireRole roles={REVIEW_ROLES.concat('STUDENT')}><WeeklyReportsPage /></RequireRole> },
      { path: '/supervision-visits', element: <RequireRole roles={['ACADEMIC_SUPERVISOR']}><SupervisionVisitsPage /></RequireRole> },
      { path: '/attendance', element: <RequireRole roles={['STUDENT', 'COORDINATOR', 'HOD', 'COMPANY_SUPERVISOR', 'ACADEMIC_SUPERVISOR']}><AttendancePage /></RequireRole> },

      { path: '/opportunities', element: <RequireAuth><OpportunitiesPage /></RequireAuth> },

      { path: '/students', element: <RequireRole roles={['HOD', 'COORDINATOR']}><StudentsPage /></RequireRole> },

      { path: '/evaluations', element: <RequireRole roles={REVIEW_ROLES}><EvaluationsPage /></RequireRole> },
      { path: '/evaluations/:id', element: <RequireRole roles={REVIEW_ROLES}><EvaluationDetailPage /></RequireRole> },

      { path: '/defense-sessions', element: <RequireRole roles={DEFENSE_ROLES}><DefenseSessionsPage /></RequireRole> },
      { path: '/defense-sessions/:id', element: <RequireRole roles={DEFENSE_ROLES}><DefenseSessionDetailPage /></RequireRole> },

      { path: '/final-results', element: <RequireRole roles={MANAGER_ROLES.concat('STUDENT')}><FinalResultsPage /></RequireRole> },
      { path: '/final-results/:id', element: <RequireRole roles={MANAGER_ROLES.concat('STUDENT')}><FinalResultDetailPage /></RequireRole> },

      { path: '/monitoring', element: <RequireRole roles={MANAGER_ROLES}><MonitoringPage /></RequireRole> },
      { path: '/grade-configurations', element: <RequireRole roles={MANAGER_ROLES}><GradeConfigurationsPage /></RequireRole> },
      { path: '/audit-logs', element: <RequireRole roles={MANAGER_ROLES}><AuditLogsPage /></RequireRole> },
      { path: '/departments', element: <RequireRole roles={['COORDINATOR']}><DepartmentsPage /></RequireRole> },
      { path: '/imports', element: <RequireRole roles={['COORDINATOR']}><ImportPage /></RequireRole> },

      // Phase E–I new routes
      { path: '/progress-reports', element: <RequireRole roles={PLACEMENT_ROLES}><ProgressReportsPage /></RequireRole> },
      { path: '/placements/:placementId/clearance', element: <RequireRole roles={['STUDENT','COORDINATOR','HOD','COMPANY_SUPERVISOR','ACADEMIC_SUPERVISOR']}><ClearancePage /></RequireRole> },
      { path: '/branding-config', element: <RequireRole roles={['COORDINATOR']}><BrandingConfigPage /></RequireRole> },
      { path: '/internship-configurations', element: <RequireRole roles={['COORDINATOR','HOD']}><InternshipConfigurationsPage /></RequireRole> },

      { path: '/student/my-placement', element: <RequireRole roles={['STUDENT']}><MyPlacementPage /></RequireRole> },
      { path: '/student/support-letter', element: <RequireRole roles={['STUDENT']}><SupportLetterPage /></RequireRole> },
      { path: '/student/evaluation-status', element: <RequireRole roles={['STUDENT']}><EvaluationStatusPage /></RequireRole> },
      { path: '/student/final-report', element: <RequireRole roles={['STUDENT']}><FinalReportPage /></RequireRole> },
      { path: '/student/documents', element: <RequireRole roles={['STUDENT']}><DocumentsPage /></RequireRole> },
    ],
  },
  {
    path: '/evaluate/company/:token',
    element: <CompanyEvaluationTokenPage />,
  },
  {
    path: '*',
    element: <NotFoundPage />,
  },
  ],
  {
    future: {
      v7_startTransition: true,
      v7_relativeSplatPath: true,
    },
  }
);

export default router;