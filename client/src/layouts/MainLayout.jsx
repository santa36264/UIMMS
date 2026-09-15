import { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import Header from '../components/layout/Header.jsx';
import Sidebar from '../components/layout/Sidebar.jsx';
import ToastContainer from '../components/ui/Toast.jsx';
import OfflineBanner from '../components/ui/OfflineBanner.jsx';
import useUiStore from '../stores/uiStore.js';
import useSyncStore from '../stores/syncStore.js';

/**
 * Main application layout for authenticated/content areas.
 * Responsive: collapsible sidebar on mobile, fixed sidebar on desktop.
 */
export default function MainLayout() {
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);

  // Global offline/sync integration (§22): attach listeners and flush any
  // offline logbook queue when connectivity is restored/login starts online.
  useEffect(() => {
    const { attachListeners, syncNow, connectionStatus } = useSyncStore.getState();
    attachListeners();
    if (connectionStatus === 'ONLINE') syncNow();
  }, []);

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50">
      <Sidebar open={sidebarOpen} onClose={toggleSidebar} />
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Header onMenuClick={toggleSidebar} />
        <OfflineBanner />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
      <ToastContainer />
    </div>
  );
}