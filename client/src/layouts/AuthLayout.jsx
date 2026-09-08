import { Outlet } from 'react-router-dom';

/**
 * Auth layout: a centered, responsive shell for login/register style pages.
 */
export default function AuthLayout() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-8">
      <div className="w-full max-w-md">
        <header className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-slate-900">
            University Internship Management
          </h1>
          <p className="mt-1 text-sm text-slate-600">Monitoring System</p>
        </header>
        <main className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
