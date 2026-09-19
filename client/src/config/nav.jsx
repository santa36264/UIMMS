export const ROLES = {
  STUDENT: 'STUDENT',
  COORDINATOR: 'COORDINATOR',
  HOD: 'HOD',
  COMPANY_SUPERVISOR: 'COMPANY_SUPERVISOR',
  ACADEMIC_SUPERVISOR: 'ACADEMIC_SUPERVISOR',
};

export const ROLE_LABELS = {
  STUDENT: 'Student',
  COORDINATOR: 'Coordinator',
  HOD: 'Department Head',
  COMPANY_SUPERVISOR: 'Company Supervisor',
  ACADEMIC_SUPERVISOR: 'Academic Supervisor',
};

const Icons = {
  dashboard: (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10" />
    </svg>
  ),
  briefcase: (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
    </svg>
  ),
  file: (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  ),
  building: (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
    </svg>
  ),
  users: (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
    </svg>
  ),
  clip: (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
    </svg>
  ),
  check: (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ),
  calendar: (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  ),
  book: (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
    </svg>
  ),
  report: (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  ),
  edit: (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
    </svg>
  ),
  grade: (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
    </svg>
  ),
  bell: (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
    </svg>
  ),
};

export function NavItemsForRoles(roles) {
  const has = (...allowed) => allowed.some((r) => roles.includes(r));

  const groups = [];

  groups.push({
    label: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: Icons.dashboard, exact: true },
    ],
  });

  const placementItems = [];
  if (has('STUDENT', 'COORDINATOR', 'HOD')) {
    placementItems.push({ to: '/placement-requests', label: 'Placement Requests', icon: Icons.file });
  }
  if (has('STUDENT', 'COORDINATOR', 'HOD', 'COMPANY_SUPERVISOR', 'ACADEMIC_SUPERVISOR')) {
    placementItems.push({
      to: '/placements',
      label: has('STUDENT') ? 'My Placements' : 'Placements',
      icon: Icons.briefcase,
    });
  }
  if (has('COORDINATOR')) {
    placementItems.push({ to: '/acceptance-submissions', label: 'Acceptances', icon: Icons.check });
  }
  if (placementItems.length) groups.push({ label: 'Placement', items: placementItems });

  const orgItems = [];
  if (has('COORDINATOR', 'HOD')) {
    orgItems.push({ to: '/students', label: 'Students', icon: Icons.users });
    orgItems.push({ to: '/organizations', label: 'Organizations', icon: Icons.building });
    orgItems.push({ to: '/company-supervisors', label: 'Company Supervisors', icon: Icons.users });
    orgItems.push({ to: '/opportunities', label: 'Opportunities', icon: Icons.briefcase });
    orgItems.push({ to: '/supervisor-assignments', label: 'Supervisor Assignments', icon: Icons.users });
    orgItems.push({ to: '/academic-advisors', label: 'Academic Advisors', icon: Icons.users });
  }
  if (has('COORDINATOR')) {
    orgItems.push({ to: '/hod-profiles', label: 'Department Heads', icon: Icons.users });
  }
  if (has('COMPANY_SUPERVISOR')) {
    orgItems.push({ to: '/company-supervisors/me', label: 'My Students', icon: Icons.users });
    orgItems.push({ to: '/opportunities', label: 'Opportunities', icon: Icons.briefcase });
  }
  if (has('ACADEMIC_SUPERVISOR')) {
    orgItems.push({ to: '/supervisor-assignments/me', label: 'My Assignments', icon: Icons.users });
  }
  if (has('STUDENT')) {
    orgItems.push({ to: '/opportunities', label: 'Opportunities', icon: Icons.briefcase });
  }
  if (orgItems.length) groups.push({ label: 'People', items: orgItems });

  const logbookItems = [];
  if (has('STUDENT')) {
    logbookItems.push({ to: '/logbook', label: 'Logbook', icon: Icons.book });
  }
  if (has('COMPANY_SUPERVISOR', 'ACADEMIC_SUPERVISOR', 'COORDINATOR', 'HOD')) {
    logbookItems.push({ to: '/daily-activities', label: 'Daily Activities', icon: Icons.book });
  }
  if (has('STUDENT', 'COMPANY_SUPERVISOR', 'ACADEMIC_SUPERVISOR', 'COORDINATOR', 'HOD')) {
    logbookItems.push({ to: '/weekly-reports', label: 'Weekly Reports', icon: Icons.report });
    logbookItems.push({ to: '/progress-reports', label: 'Monthly Reports', icon: Icons.report });
  }
  if (has('ACADEMIC_SUPERVISOR')) {
    logbookItems.push({ to: '/supervision-visits', label: 'Supervision Visits', icon: Icons.book });
  }
  if (has('STUDENT', 'COORDINATOR', 'HOD', 'COMPANY_SUPERVISOR', 'ACADEMIC_SUPERVISOR')) {
    logbookItems.push({ to: '/attendance', label: 'Attendance', icon: Icons.calendar });
  }
  if (logbookItems.length) groups.push({ label: 'Logbook', items: logbookItems });

  const monitoringItems = [];
  if (has('COMPANY_SUPERVISOR', 'ACADEMIC_SUPERVISOR', 'COORDINATOR', 'HOD')) {
    monitoringItems.push({ to: '/evaluations', label: 'Evaluations', icon: Icons.edit });
  }
  if (has('COORDINATOR', 'HOD', 'ACADEMIC_SUPERVISOR')) {
    monitoringItems.push({ to: '/defense-sessions', label: 'Defense Sessions', icon: Icons.grade });
  }
  if (has('COORDINATOR', 'HOD', 'STUDENT')) {
    monitoringItems.push({ to: '/final-results', label: 'Final Results', icon: Icons.grade });
  }
  if (monitoringItems.length) groups.push({ label: 'Assessment', items: monitoringItems });

  const studentItems = [];
  if (has('STUDENT')) {
    studentItems.push({ to: '/student/my-placement', label: 'My Placement', icon: Icons.briefcase });
    studentItems.push({ to: '/student/documents', label: 'Documents', icon: Icons.file });
    studentItems.push({ to: '/student/support-letter', label: 'Support Letter', icon: Icons.file });
    studentItems.push({ to: '/student/evaluation-status', label: 'Evaluation Status', icon: Icons.edit });
    studentItems.push({ to: '/student/final-report', label: 'Final Report', icon: Icons.report });
  }
  if (studentItems.length) groups.push({ label: 'Student', items: studentItems });

  const governanceItems = [];
  if (has('COORDINATOR', 'HOD')) {
    governanceItems.push({ to: '/monitoring', label: 'Monitoring', icon: Icons.grade });
    governanceItems.push({ to: '/grade-configurations', label: 'Grade Configurations', icon: Icons.grade });
    governanceItems.push({ to: '/audit-logs', label: 'Audit Logs', icon: Icons.report });
  }
  if (has('COORDINATOR')) {
    governanceItems.push({ to: '/departments', label: 'Departments', icon: Icons.building });
    governanceItems.push({ to: '/internship-configurations', label: 'Internship Config', icon: Icons.clip });
    governanceItems.push({ to: '/branding-config', label: 'University Branding', icon: Icons.file });
    governanceItems.push({ to: '/imports', label: 'Bulk Import', icon: Icons.users });
  }
  if (has('HOD') && !has('COORDINATOR')) {
    governanceItems.push({ to: '/students', label: 'Bulk Import', icon: Icons.users });
  }
  if (governanceItems.length) groups.push({ label: 'Governance', items: governanceItems });

  groups.push({
    label: 'Account',
    items: [
      { to: '/profile', label: 'Profile', icon: Icons.users, exact: false },
      { to: '/notifications', label: 'Notifications', icon: Icons.bell, exact: false },
    ],
  });

  return groups;
}