# UIMMS Frontend Redesign Baseline

Recorded before redesign work. Source: `client/src/routes/index.jsx`, `client/src/services/api.js`, feature API modules, Zustand stores, and the completed source audit.

## Working tree at baseline

- Branch: `main`
- Commit: `546b818 updated`
- `git status --short --untracked-files=all`: clean

## Route inventory

### Public

| Route | Component |
|---|---|
| `/login` | `pages/LoginPage.jsx` |
| `/forgot-password` | `pages/ForgotPasswordPage.jsx` |
| `/reset-password` | `pages/ResetPasswordPage.jsx` |
| `/auth/activate/:token` | `pages/ActivateAccountPage.jsx` |
| `/verify` | `pages/VerifyPage.jsx` |
| `/verify/:code` | `pages/VerifyPage.jsx` |
| `/evaluate/company/:token` | `features/publicEvaluation/CompanyEvaluationTokenPage.jsx` |
| `*` | `pages/NotFoundPage.jsx` |

### Authenticated application shell

| Route | Component |
|---|---|
| `/dashboard` | `pages/DashboardPage.jsx` |
| `/profile` | `pages/ProfilePage.jsx` |
| `/change-password` | `pages/ChangePasswordPage.jsx` |
| `/notifications` | `pages/NotificationsPage.jsx` |
| `/placement-requests` | `features/placementRequests/PlacementRequestsPage.jsx` |
| `/placement-requests/:id` | `features/placementRequests/PlacementRequestDetailPage.jsx` |
| `/placements` | `features/placements/PlacementsPage.jsx` |
| `/placements/create-from-request` | `features/placements/CreatePlacementFromRequestPage.jsx` |
| `/placements/:id` | `features/placements/PlacementDetailPage.jsx` |
| `/acceptance-submissions` | `features/acceptance/AcceptanceSubmissionsPage.jsx` |
| `/organizations` | `features/organizations/OrganizationsPage.jsx` |
| `/organizations/:id` | `features/organizations/OrganizationDetailPage.jsx` |
| `/company-supervisors` | `features/companySupervisors/CompanySupervisorsPage.jsx` |
| `/company-supervisors/me` | `features/companySupervisors/CompanySupervisorsPage.jsx` |
| `/company-supervisors/:id` | `features/companySupervisors/CompanySupervisorDetailPage.jsx` |
| `/supervisor-assignments` | `features/supervisorAssignments/SupervisorAssignmentsPage.jsx` |
| `/supervisor-assignments/me` | `features/supervisorAssignments/MyAssignmentsPage.jsx` |
| `/supervisor-assignments/:id` | `features/supervisorAssignments/SupervisorAssignmentDetailPage.jsx` |
| `/hod-profiles` | `features/hodProfiles/HodProfilesPage.jsx` |
| `/academic-advisors` | `features/academicSupervisors/AcademicSupervisorsPage.jsx` |
| `/logbook` | `features/dailyActivities/LogbookPage.jsx` |
| `/daily-activities` | `features/dailyActivities/DailyActivitiesPage.jsx` |
| `/weekly-reports` | `features/weeklyReports/WeeklyReportsPage.jsx` |
| `/supervision-visits` | `features/supervisionVisits/SupervisionVisitsPage.jsx` |
| `/attendance` | `features/attendance/AttendancePage.jsx` |
| `/opportunities` | `features/opportunities/OpportunitiesPage.jsx` |
| `/students` | `features/students/StudentsPage.jsx` |
| `/evaluations` | `features/evaluations/EvaluationsPage.jsx` |
| `/evaluations/:id` | `features/evaluations/EvaluationDetailPage.jsx` |
| `/defense-sessions` | `features/defense/DefenseSessionsPage.jsx` |
| `/defense-sessions/:id` | `features/defense/DefenseSessionDetailPage.jsx` |
| `/final-results` | `features/finalResults/FinalResultsPage.jsx` |
| `/final-results/:id` | `features/finalResults/FinalResultDetailPage.jsx` |
| `/monitoring` | `features/monitoring/MonitoringPage.jsx` |
| `/grade-configurations` | `features/gradeConfigurations/GradeConfigurationsPage.jsx` |
| `/audit-logs` | `features/auditLogs/AuditLogsPage.jsx` |
| `/departments` | `features/departments/DepartmentsPage.jsx` |
| `/imports` | `features/imports/ImportPage.jsx` |
| `/progress-reports` | `features/progressReports/ProgressReportsPage.jsx` |
| `/placements/:placementId/clearance` | `features/clearance/ClearancePage.jsx` |
| `/branding-config` | `features/brandingConfig/BrandingConfigPage.jsx` |
| `/internship-configurations` | `features/internshipConfigurations/InternshipConfigurationsPage.jsx` |
| `/student/my-placement` | `features/student/MyPlacementPage.jsx` |
| `/student/support-letter` | `features/student/SupportLetterPage.jsx` |
| `/student/evaluation-status` | `features/student/EvaluationStatusPage.jsx` |
| `/student/final-report` | `features/student/FinalReportPage.jsx` |
| `/student/documents` | `features/student/DocumentsPage.jsx` |

`/` redirects to `/dashboard`.

## Contracts that must be preserved

- Axios response interceptor returns `response.data`.
- List responses: `{ data: [...], meta }`.
- Single-record helpers may return `body.data`.
- `getErrorMessage(error)` remains compatible with all consumers.
- `usePagedList` fetchers return `{ data, meta }`.
- Token keys: `ui_access_token`, `ui_refresh_token`, `ui_active_role`.
- Refresh: single-flight, one retry on eligible 401, no refresh for `/auth/` URLs.
- Store hooks: `useAuthStore`, `useUiStore`, `useNotificationStore`, `useToastStore`, `useSyncStore`.
- `activeRole` is UI presentation only; `RequireRole` checks actual `user.roles`.
- Offline DB: `uimms-offline`, version 1, store `dailyActivities`.
- Queue record: `{ payload, state, attempts, error, createdAt }`.
- Multipart field names: `photo`, `file`, `type`, `fileName`, `dryRun='1'`.
- PWA: `registerType: 'autoUpdate'`, manifest identity/icons, `start_url: '/dashboard'`, workbox asset pattern.

## Validation checklist

- [ ] `npm run build` succeeds.
- [ ] All baseline routes still resolve.
- [ ] Login, logout, session restore and refresh still work.
- [ ] Five roles render their intended dashboard.
- [ ] `activeRole` does not affect authorization.
- [ ] Notifications preserve authoritative unread count.
- [ ] Offline logbook queue and manual sync still work.
- [ ] Uploads/downloads retain field names and authentication.
- [ ] No backend, Prisma, controller or service files are modified.
- [ ] No mock production dashboard data is introduced.
