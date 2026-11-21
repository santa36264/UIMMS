import { Link, useLocation } from 'react-router-dom';

/** Static labels for the first path segment of an authenticated route. */
const TOP_LABELS = {
  dashboard: 'Dashboard',
  profile: 'Profile',
  notifications: 'Notifications',
  'change-password': 'Change password',
  'placement-requests': 'Placement Requests',
  placements: 'Placements',
  'acceptance-submissions': 'Acceptances',
  organizations: 'Organizations',
  'company-supervisors': 'Company Supervisors',
  'supervisor-assignments': 'Supervisor Assignments',
  'hod-profiles': 'Department Heads',
  'academic-advisors': 'Academic Advisors',
  logbook: 'Logbook',
  'daily-activities': 'Daily Activities',
  'weekly-reports': 'Weekly Reports',
  'supervision-visits': 'Supervision Visits',
  attendance: 'Attendance',
  opportunities: 'Opportunities',
  students: 'Students',
  evaluations: 'Evaluations',
  'defense-sessions': 'Defense Sessions',
  'final-results': 'Final Results',
  monitoring: 'Monitoring',
  'grade-configurations': 'Grade Configurations',
  'audit-logs': 'Audit Logs',
  departments: 'Departments',
  imports: 'Bulk Import',
  'progress-reports': 'Monthly Reports',
  'branding-config': 'University Branding',
  'internship-configurations': 'Internship Config',
  student: 'Student',
};

/** Only real list/index routes are safe link targets for the first crumb. */
const LINKABLE_ROOTS = new Set(Object.keys(TOP_LABELS));

const EXACT_LABELS = {
  '/company-supervisors/me': 'My Students',
  '/supervisor-assignments/me': 'My Assignments',
};

const SUB_LABELS = {
  'create-from-request': 'Create from request',
  clearance: 'Clearance',
  me: 'My details',
};

function humanize(value) {
  return String(value || '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/** Database ids and verification tokens are not useful breadcrumb text. */
function looksLikeId(value) {
  if (!value) return false;
  if (/^\d+$/.test(value)) return true;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(value)) return true;
  return value.length >= 32 && /^[A-Za-z0-9_-]+$/.test(value);
}

/**
 * Derive a short, readable trail from the current location. Deliberately
 * independent of the nav config: detail routes should still produce a trail
 * even when they have no sidebar entry.
 */
export function getBreadcrumbs(pathname = '') {
  const segments = String(pathname).split('/').filter(Boolean);
  if (!segments.length) return [];

  const [root, ...rest] = segments;

  if (root === 'evaluate') return [{ label: 'Company evaluation' }];
  if (root === 'verify') return [{ label: 'Support letter verification' }];
  if (root === 'auth') return [{ label: 'Account activation' }];

  const rootLabel = TOP_LABELS[root] || humanize(root);
  // `/student` itself is not a route — only its children are.
  const rootTarget = LINKABLE_ROOTS.has(root) && root !== 'student' ? `/${root}` : null;
  const crumbs = [{ label: rootLabel, to: rootTarget }];

  if (root === 'student') {
    const sub = rest[0];
    if (sub) crumbs.push({ label: SUB_LABELS[sub] || humanize(sub) });
    return crumbs;
  }

  rest.forEach((segment) => {
    if (looksLikeId(segment)) crumbs.push({ label: 'Details' });
    else crumbs.push({ label: SUB_LABELS[segment] || humanize(segment) });
  });

  const exact = EXACT_LABELS[`/${segments.join('/')}`];
  if (exact && crumbs.length > 1) crumbs[crumbs.length - 1] = { label: exact };

  return crumbs;
}

export default function Breadcrumbs() {
  const { pathname } = useLocation();
  const crumbs = getBreadcrumbs(pathname);

  if (!crumbs.length) return null;

  return (
    <nav
      aria-label="Breadcrumb"
      className="shrink-0 border-b border-slate-200/80 bg-white/60 px-4 py-1.5 sm:px-6"
    >
      <ol className="flex flex-wrap items-center gap-1 text-[11px] font-medium text-slate-500 sm:text-xs">
        {crumbs.map((crumb, index) => {
          const isLast = index === crumbs.length - 1;
          return (
            <li key={`${crumb.label}-${index}`} className="flex items-center gap-1">
              {index > 0 && (
                <svg
                  className="h-3 w-3 shrink-0 text-slate-300"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              )}
              {crumb.to && !isLast ? (
                <Link
                  to={crumb.to}
                  className="rounded px-0.5 hover:text-brand-700 hover:underline focus:outline-none focus:ring-2 focus:ring-brand-300"
                >
                  {crumb.label}
                </Link>
              ) : (
                <span
                  aria-current={isLast ? 'page' : undefined}
                  className={isLast ? 'text-slate-700' : undefined}
                >
                  {crumb.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
