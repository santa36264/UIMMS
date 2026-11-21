import { useAuthStore } from '../stores/authStore';
import { resolveDashboardRole } from '../features/dashboard/roleRouting';
import CoordinatorDashboard from '../features/dashboard/dashboards/CoordinatorDashboard';
import HodDashboard from '../features/dashboard/dashboards/HodDashboard';
import AcademicSupervisorDashboard from '../features/dashboard/dashboards/AcademicSupervisorDashboard';
import CompanySupervisorDashboard from '../features/dashboard/dashboards/CompanySupervisorDashboard';
import StudentDashboard from '../features/dashboard/dashboards/StudentDashboard';
import UnsupportedRole from '../features/dashboard/components/UnsupportedRole';

const DASHBOARDS = {
  COORDINATOR: CoordinatorDashboard,
  HOD: HodDashboard,
  ACADEMIC_SUPERVISOR: AcademicSupervisorDashboard,
  COMPANY_SUPERVISOR: CompanySupervisorDashboard,
  STUDENT: StudentDashboard,
};

/**
 * Thin role dispatcher for /dashboard.
 *
 * Role choice is presentation-only: it selects which composition is rendered
 * and never changes authorization or server scope. An `activeRole` that is
 * present in `user.roles` wins; otherwise the fixed preference order documented
 * in `roleRouting.js` is used.
 */
export default function DashboardPage() {
  const user = useAuthStore((state) => state.user);
  const activeRole = useAuthStore((state) => state.activeRole);
  const role = resolveDashboardRole(user, activeRole);
  const Dashboard = role ? DASHBOARDS[role] : null;

  if (!Dashboard) {
    return <UnsupportedRole role={role} roles={user?.roles || []} />;
  }

  return <Dashboard />;
}
