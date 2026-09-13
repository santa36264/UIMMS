import { create } from 'zustand';
import api from '../services/api';

/**
 * Notification store — lightweight unread-state holder used by the global
 * shell. The notification center page owns its own paginated data.
 */
export const useNotificationStore = create((set) => ({
  unread: 0,
  loading: false,
  setUnread: (n) => set({ unread: n }),
  refreshUnread: async () => {
    set({ loading: true });
    try {
      const body = await api.get('/notifications?limit=1&isRead=false');
      set({ unread: body.meta?.total ?? 0, loading: false });
    } catch {
      set({ loading: false });
    }
  },
  decrement: (n = 1) =>
    set((s) => ({ unread: Math.max(0, s.unread - n) })),
  resetUnread: () => set({ unread: 0 }),
}));

export default useNotificationStore;