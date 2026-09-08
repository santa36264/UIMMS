import axios from 'axios';

/**
 * Centralized Axios instance for all API requests.
 *
 * Components and domain services should import from here and never
 * duplicate base URL / interceptor configuration. Authentication token
 * injection and global error handling are wired via interceptors.
 */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor - attaches the authentication token when available.
// Token handling is implemented in the authentication stage.
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('ui_access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor - normalizes errors for consistent handling.
// Global error handling / 401 refresh logic is implemented in a later stage.
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    return Promise.reject(error);
  }
);

export default api;
