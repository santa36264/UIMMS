import { Outlet } from 'react-router-dom';
import Header from '../components/layout/Header.jsx';
import Sidebar from '../components/layout/Sidebar.jsx';
import ToastContainer from '../components/ui/Toast.jsx';
import useUiStore from '../stores/uiStore.js';

/**
 * Main application layout for authenticated/content areas.
 * Responsive: collapsible sidebar on mobile, fixed sidebar on desktop.
 */
export default function MainLayout() {
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar open={sidebarOpen} onClose={toggleSidebar} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header onMenuClick={toggleSidebar} />
        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
      <ToastContainer />
    </div>
  );
}