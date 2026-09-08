import { create } from 'zustand';

/**
 * Example domain-oriented Zustand store.
 * Purpose: demonstrates the established store pattern. Auth state is NOT
 * implemented here — it will be added in the authentication stage.
 * Future stores follow this structure (e.g. stores/authStore.js,
 * stores/placementStore.js, stores/notificationStore.js).
 */
export const useUiStore = create((set) => ({
  sidebarOpen: false,
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
}));

export default useUiStore;
