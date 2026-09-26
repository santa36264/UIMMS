import axios from 'axios';

/**
 * Centralized Axios instance for all API requests (Stage 17).
 *
 * Access + refresh token handling:
 *  - The access token is attached as a Bearer header on every request.
 *  - On a 401 for a non-auth endpoint, a single-flight refresh is attempted
 *    using the stored refresh token. The original request is retried once.
 *  - If refresh fails, frontend session state is cleared and a
 *    `ui:session-expired` event is dispatched so guards can redirect.
 *  - Auth endpoints are never refresh-retried (prevents infinite loops).
 */

export const ACCESS_TOKEN_KEY = 'ui_access_token';
export const REFRESH_TOKEN_KEY = 'ui_refresh_token';

export const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1';

const api = axios.create({
  baseURL: apiBase,
  timeout: 20000,
  // Content-Type is intentionally NOT set as a default here.
  // For JSON requests Axios sets it automatically when the body is a plain
  // object. For FormData (file uploads) Axios must auto-detect and set
  // multipart/form-data with the correct boundary — a hardcoded JSON default
  // would override that and break multer on the server.
});

export function getAccessToken() {
  return localStorage.getItem(ACCESS_TOKEN_KEY);
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_TOKEN_KEY);
}

let refreshPromise = null;

function expireSession() {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  localStorage.removeItem(REFRESH_TOKEN_KEY);
  window.dispatchEvent(new CustomEvent('ui:session-expired'));
}

async function refreshSession() {
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    throw new Error('No refresh token available');
  }
  const { data } = await axios.post(
    `${api.defaults.baseURL}/auth/refresh`,
    { refreshToken },
    { timeout: 15000 }
  );
  const payload = data && data.data ? data.data : data;
  if (!payload || !payload.accessToken) {
    throw new Error('Refresh response did not include an access token');
  }
  localStorage.setItem(ACCESS_TOKEN_KEY, payload.accessToken);
  if (payload.refreshToken) {
    localStorage.setItem(REFRESH_TOKEN_KEY, payload.refreshToken);
  }
  return payload.accessToken;
}

api.interceptors.request.use(
  (config) => {
    const token = getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    const original = error.config || {};
    const status = error.response ? error.response.status : null;
    const url = original.url || '';
    const isAuthCall = url.includes('/auth/');
    const isRetryable = status === 401 && !original._retried && !isAuthCall;

    if (isRetryable) {
      original._retried = true;
      try {
        refreshPromise = refreshPromise || refreshSession();
        const token = await refreshPromise;
        refreshPromise = null;
        original.headers = {
          ...original.headers,
          Authorization: `Bearer ${token}`,
        };
        return await api(original);
      } catch (refreshError) {
        refreshPromise = null;
        expireSession();
        return Promise.reject(refreshError);
      }
    }

    if (status === 401 && isAuthCall) {
      return Promise.reject(error);
    }

    return Promise.reject(error);
  }
);

/**
 * Normalize an API error into a human readable message.
 */
export function getErrorMessage(error) {
  if (error && error.response && error.response.data) {
    const data = error.response.data;
    if (data.errors) {
      if (Array.isArray(data.errors)) {
        return data.errors
          .map((e) => (typeof e === 'string' ? e : e.message || e.path))
          .filter(Boolean)
          .join('; ');
      }
      if (typeof data.errors === 'object') {
        const parts = [];
        for (const [field, msgs] of Object.entries(data.errors)) {
          const list = (Array.isArray(msgs) ? msgs : [msgs])
            .map((m) => (typeof m === 'string' ? m : m?.message || m?.path))
            .filter(Boolean)
            .join('; ');
          parts.push(list ? `${field}: ${list}` : field);
        }
        if (parts.length) return parts.join('; ');
      }
    }
    if (typeof data.message === 'string') return data.message;
    return 'Request failed. Please try again.';
  }
  if (error && error.message) {
    if (error.code === 'ECONNABORTED') return 'The request timed out. Please try again.';
    return error.message;
  }
  return 'Request failed. Please try again.';
}

export default api;