import axios from 'axios';
import { storage } from './storage.js';
import { config } from '../config/env.js';

export const apiClient = axios.create({
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

async function getMobileDeviceId() {
  let id = await storage.getItem('shikshio_device_id');
  if (!id) {
    id = `mob-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    await storage.setItem('shikshio_device_id', id);
  }
  return id;
}

// Request interceptor to attach school subdomain baseURL, device id, and auth token
apiClient.interceptors.request.use(async (reqConfig) => {
  const [schoolSlug, token, deviceId] = await Promise.all([
    storage.getItem('school_slug'),
    storage.getItem('access_token'),
    getMobileDeviceId(),
  ]);

  if (schoolSlug) {
    reqConfig.baseURL = `${config.DEFAULT_PROTOCOL}://${schoolSlug}.${config.ROOT_DOMAIN}/api/v1`;
  }

  reqConfig.headers['X-Device-Id'] = deviceId;

  if (token) {
    reqConfig.headers['Authorization'] = `Bearer ${token}`;
  }

  return reqConfig;
});

let sessionReplacedCallback = null;

export function registerSessionReplacedHandler(fn) {
  sessionReplacedCallback = fn;
}

// Response interceptor for token refresh & 401 / single-session eviction handling
apiClient.interceptors.response.use(
  (res) => res,
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 && error.response?.data?.code === 'SESSION_REPLACED') {
      await storage.removeItem('access_token');
      await storage.removeItem('refresh_token');
      await storage.removeItem('auth_user');
      await storage.removeItem('must_change_password');
      if (sessionReplacedCallback) {
        sessionReplacedCallback(
          error.response.data.message || 'You have been logged out because your account was signed in on another device.'
        );
      }
      return Promise.reject(error);
    }

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !originalRequest.url?.includes('/auth/login')) {
      originalRequest._retry = true;
      try {
        const refreshToken = await storage.getItem('refresh_token');
        if (refreshToken && originalRequest.baseURL) {
          const res = await axios.post(
            `${originalRequest.baseURL}/auth/refresh`,
            { refreshToken }
          );
          if (res.data?.data?.accessToken) {
            const { accessToken: newAccess, refreshToken: newRefresh } = res.data.data;
            await storage.setItem('access_token', newAccess);
            if (newRefresh) {
              await storage.setItem('refresh_token', newRefresh);
            }
            originalRequest.headers['Authorization'] = `Bearer ${newAccess}`;
            return apiClient(originalRequest);
          }
        }
      } catch {
        await storage.removeItem('access_token');
        await storage.removeItem('refresh_token');
        await storage.removeItem('auth_user');
      }
    }
    return Promise.reject(error);
  }
);
