import axios from 'axios';
import { env } from '../config/env.js';

export const api = axios.create({
  baseURL: env.API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

function clearLocalSessionAndRedirect(targetPath = null) {
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  localStorage.removeItem('user');
  localStorage.removeItem('must_change_password');
  window.dispatchEvent(new Event('auth:session-cleared'));
  if (targetPath && window.location.pathname !== targetPath) {
    window.location.href = targetPath;
  }
}

function getDeviceId() {
  let id = localStorage.getItem('shikshio_device_id');
  if (!id) {
    id = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem('shikshio_device_id', id);
  }
  return id;
}

// Request interceptor: attach bearer token, device fingerprint, and secret super-admin API prefix
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  config.headers['X-Device-Id'] = getDeviceId();
  if (config.url && config.url.startsWith('/super-admin') && env.SUPER_ADMIN_API_PREFIX) {
    config.url = `/${env.SUPER_ADMIN_API_PREFIX}${config.url.slice('/super-admin'.length)}`;
  }
  return config;
});

// Response interceptor: refresh token or redirect cleanly when session is revoked
api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const data = error.response?.data;

    // Restricted token trying to access normal API -> enforce password change screen
    if (status === 403 && data?.requirePasswordChange) {
      localStorage.setItem('must_change_password', 'true');
      if (window.location.pathname !== '/change-password') {
        window.location.href = '/change-password';
      }
      return Promise.reject(error);
    }

    // Paused / suspended school -> clear stale session and show unavailable screen
    if (status === 403 && (data?.schoolStatus === 'paused' || data?.schoolStatus === 'suspended')) {
      clearLocalSessionAndRedirect('/login/admin');
      return Promise.reject(error);
    }

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes('/auth/login') &&
      !originalRequest.url?.includes('/auth/refresh')
    ) {
      originalRequest._retry = true;
      try {
        const refreshToken = localStorage.getItem('refresh_token');
        if (refreshToken) {
          const isSuperAdmin =
            window.location.pathname.startsWith(`/${env.SUPER_ADMIN_PORTAL_PATH}`) ||
            window.location.pathname.startsWith('/super-admin') ||
            window.location.hostname.startsWith(env.ADMIN_SUBDOMAIN) ||
            new URLSearchParams(window.location.search).get('mode') === 'admin';
          const refreshUrl = isSuperAdmin
            ? `/${env.SUPER_ADMIN_API_PREFIX}/auth/refresh`
            : '/auth/refresh';
          const res = await axios.post(
            `${env.API_BASE_URL}${refreshUrl}`,
            { refreshToken },
            { withCredentials: true }
          );
          if (res.data?.data?.accessToken) {
            const { accessToken, refreshToken: newRefresh } = res.data.data;
            localStorage.setItem('access_token', accessToken);
            if (newRefresh) {
              localStorage.setItem('refresh_token', newRefresh);
            }
            originalRequest.headers.Authorization = `Bearer ${accessToken}`;
            return api(originalRequest);
          }
        }
      } catch {
        // Refresh token missing, expired, or revoked (e.g. after Admin Reset Password)
      }

      clearLocalSessionAndRedirect();
    }

    return Promise.reject(error);
  }
);
