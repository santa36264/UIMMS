import { create } from 'zustand';
import api, { getAccessToken, getRefreshToken } from '../services/api';

/**
 * Authentication store.
 * Owns the current user identity and the frontend session lifecycle.
 * Tokens are kept in localStorage; the API client handles refresh rotation.
 *
 * `activeRole` (Phase 2) is the UI role the user is currently viewing as.
 * It is a pure frontend concern (server authorization is never changed by it)
 * and is persisted so navigation survives reloads. It is always clamped to the
 * user's real roles — a server-side role change re-clamps on next login/me.
 */

const ACTIVE_ROLE_KEY = 'ui_active_role';

function clampActiveRole(user, prior) {
  const roles = user?.roles || [];
  if (!roles.length) return null;
  if (prior && roles.includes(prior)) return prior;
  return roles[0];
}

export const useAuthStore = create((set, get) => ({
  user: null,
  initialized: false,
  activeRole: null,

  setActiveRole(role) {
    const { user } = get();
    const next = clampActiveRole(user, role);
    if (next) localStorage.setItem(ACTIVE_ROLE_KEY, next);
    else localStorage.removeItem(ACTIVE_ROLE_KEY);
    set({ activeRole: next });
  },

  setSessionUser(user) {
    const prior = localStorage.getItem(ACTIVE_ROLE_KEY) || undefined;
    set({ user, activeRole: clampActiveRole(user, prior), initialized: true });
  },

  setUserPhoto(photoUrl) {
    const current = get().user || {};
    set({ user: { ...current, photoUrl } });
  },

  restoreSession: async () => {
    if (!getAccessToken()) {
      set({ user: null, initialized: true, activeRole: null });
      return;
    }
    try {
      const body = await api.get('/auth/me');
      set({
        user: body.data,
        activeRole: clampActiveRole(body.data),
        initialized: true,
      });
    } catch {
      set({ user: null, initialized: true, activeRole: null });
    }
  },

  login: async (email, password) => {
    const body = await api.post('/auth/login', { email, password });
    const { accessToken, refreshToken, user } = body.data || {};
    if (!accessToken) {
      throw new Error('Login response did not include an access token');
    }
    localStorage.setItem('ui_access_token', accessToken);
    if (refreshToken) localStorage.setItem('ui_refresh_token', refreshToken);
    const prior = localStorage.getItem(ACTIVE_ROLE_KEY) || undefined;
    set({ user, activeRole: clampActiveRole(user, prior), initialized: true });
    return body.data;
  },

  logout: async () => {
    const refreshToken = getRefreshToken();
    if (refreshToken) {
      try {
        await api.post('/auth/logout', { refreshToken });
      } catch {
        /* best effort — local session is cleared regardless */
      }
    }
    localStorage.removeItem('ui_access_token');
    localStorage.removeItem('ui_refresh_token');
    localStorage.removeItem(ACTIVE_ROLE_KEY);
    set({ user: null, initialized: true, activeRole: null });
  },
}));

export default useAuthStore;