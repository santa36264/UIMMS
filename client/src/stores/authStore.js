import { create } from 'zustand';
import api, {
  getAccessToken,
  getRefreshToken,
  ACCESS_TOKEN_KEY,
  REFRESH_TOKEN_KEY,
} from '../services/api';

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

function persistActiveRole(role) {
  if (role) localStorage.setItem(ACTIVE_ROLE_KEY, role);
  else localStorage.removeItem(ACTIVE_ROLE_KEY);
}

export const useAuthStore = create((set, get) => ({
  user: null,
  initialized: false,
  activeRole: null,

  setActiveRole(role) {
    const next = clampActiveRole(get().user, role);
    persistActiveRole(next);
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
      // A reload must keep the role the user selected, not silently fall back
      // to the first role returned by the server.
      const prior = localStorage.getItem(ACTIVE_ROLE_KEY) || undefined;
      const activeRole = clampActiveRole(body.data, prior);
      persistActiveRole(activeRole);
      set({ user: body.data, activeRole, initialized: true });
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
    localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
    if (refreshToken) localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    const prior = localStorage.getItem(ACTIVE_ROLE_KEY) || undefined;
    const activeRole = clampActiveRole(user, prior);
    persistActiveRole(activeRole);
    set({ user, activeRole, initialized: true });
    return body.data;
  },

  /**
   * Local-only session teardown. Safe to call repeatedly: the API client may
   * dispatch `ui:session-expired` from several in-flight requests at once.
   * Guards react to `user === null` and redirect on the next render.
   */
  clearSession() {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem(ACTIVE_ROLE_KEY);
    set({ user: null, initialized: true, activeRole: null });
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
    get().clearSession();
  },
}));

export default useAuthStore;
