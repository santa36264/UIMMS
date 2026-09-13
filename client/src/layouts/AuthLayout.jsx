import { Outlet } from 'react-router-dom';
import ToastContainer from '../components/ui/Toast.jsx';

/**
 * Auth layout: a centered, responsive shell for login pages.
 */
export default function AuthLayout() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-indigo-700 via-indigo-800 to-slate-900 px-4 py-8">
      <div className="w-full max-w-md">
        <header className="mb-6 text-center text-white">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-white/10">
            <svg className="h-7 w-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold">University Internship Management</h1>
          <p className="mt-1 text-sm text-indigo-200">Monitoring System</p>
        </header>
        <main className="rounded-lg bg-white p-6 shadow-xl">
          <Outlet />
        </main>
        <footer className="mt-6 text-center text-xs text-indigo-200">
          UIMMS &middot; Placement, monitoring &amp; assessment
        </footer>
      </div>
      <ToastContainer />
    </div>
  );
}