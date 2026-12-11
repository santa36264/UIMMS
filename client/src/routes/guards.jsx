import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { CenterSpinner } from '../components/ui/Spinner';
import { hasAnyRole } from '../utils/role';

/**
 * Requires an authenticated session. While the session is being restored
 * (bootstrapping from localStorage), renders a loading state.
 */
export function RequireAuth({ children }) {
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);
  const location = useLocation();

  if (!initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <CenterSpinner message="Restoring session…" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />;
  }

  return children;
}

/**
 * Requires the authenticated user to hold at least one of the given roles.
 * Falls back to a 403 view when roles are missing.
 */
export function RequireRole({ roles, children }) {
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);

  if (!initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <CenterSpinner message="Restoring session…" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (!hasAnyRole(user.roles, roles)) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center shadow-sm">
          <p className="text-lg font-semibold text-slate-900">403</p>
          <p className="mt-1 text-sm text-slate-500">
            You do not have permission to view this page.
          </p>
        </div>
      </div>
    );
  }

  return children;
}

export function PublicOnly({ children }) {
  const user = useAuthStore((s) => s.user);
  const initialized = useAuthStore((s) => s.initialized);

  if (!initialized) return null;

  if (user) {
    return <Navigate to="/" replace />;
  }

  return children;
}