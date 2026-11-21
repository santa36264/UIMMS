import { create } from 'zustand';

/**
 * Shell-level UI state (shared by Header, Sidebar and MainLayout).
 * Kept intentionally small: only the mobile navigation drawer's visibility
 * lives here. Domain data belongs in domain stores.
 */
export const useUiStore = create((set) => ({
  sidebarOpen: false,
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
  openSidebar: () => set({ sidebarOpen: true }),
  closeSidebar: () => set({ sidebarOpen: false }),
}));

export default useUiStore;
