import { create } from 'zustand';
import api, { getAccessToken, getRefreshToken } from '../services/api';

/**
 * Authentication store.
 * Owns the current user identity and the frontend session lifecycle.
 * Tokens are kept in localStorage; the API client handles refresh rotation.
 */

export const useAuthStore = create((set) => ({
  user: null,
  initialized: false,

  setSessionUser(user) {
    set({ user, initialized: true });
  },

  restoreSession: async () => {
    if (!getAccessToken()) {
      set({ user: null, initialized: true });
      return;
    }
    try {
      const body = await api.get('/auth/me');
      set({ user: body.data, initialized: true });
    } catch {
      set({ user: null, initialized: true });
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
    set({ user, initialized: true });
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
    set({ user: null, initialized: true });
  },
}));

export default useAuthStore;