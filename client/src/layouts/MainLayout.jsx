import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import Header from '../components/layout/Header.jsx';
import Sidebar from '../components/layout/Sidebar.jsx';
import ToastContainer from '../components/ui/Toast.jsx';
import Breadcrumbs from '../components/ui/Breadcrumbs.jsx';
import OfflineBanner from '../components/ui/OfflineBanner.jsx';
import useUiStore from '../stores/uiStore.js';
import useSyncStore from '../stores/syncStore.js';

/**
 * Main application layout for authenticated/content areas.
 * Responsive: collapsible drawer on mobile, fixed rail on desktop.
 *
 * The shell is fixed to the viewport so only the main content area scrolls;
 * this prevents the document itself from drifting past the sidebar/header.
 */
export default function MainLayout() {
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const closeSidebar = useUiStore((s) => s.closeSidebar);

  // Global offline/sync integration (§22): attach listeners and flush any
  // offline logbook queue when connectivity is restored/login starts online.
  useEffect(() => {
    const { attachListeners, syncNow, connectionStatus } = useSyncStore.getState();
    attachListeners();
    if (connectionStatus === 'ONLINE') syncNow();
  }, []);

  return (
    <div
      className="fixed inset-0 flex overflow-hidden bg-slate-50 text-slate-900"
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-[70] focus:rounded-md focus:bg-brand-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      <Sidebar open={sidebarOpen} onClose={closeSidebar} />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <Header onMenuClick={toggleSidebar} sidebarOpen={sidebarOpen} />
        <Breadcrumbs />
        <OfflineBanner />
        <main
          id="main-content"
          tabIndex={-1}
          className="app-canvas min-h-0 flex-1 overflow-y-auto px-4 pb-10 pt-5 focus:outline-none sm:px-6 sm:pb-12 sm:pt-6"
        >
          <div className="mx-auto w-full max-w-[1600px]">
            <Outlet />
          </div>
        </main>
      </div>

      <ToastContainer />
    </div>
  );
}
