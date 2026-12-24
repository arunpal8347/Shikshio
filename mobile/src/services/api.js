import axios from 'axios';
import { storage } from './storage.js';
import { config } from '../config/env.js';

export const apiClient = axios.create({
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to attach school subdomain baseURL and auth token
apiClient.interceptors.request.use(async (reqConfig) => {
  const schoolSlug = await storage.getItem('school_slug');
  const token = await storage.getItem('access_token');

  if (schoolSlug) {
    reqConfig.baseURL = `${config.DEFAULT_PROTOCOL}://${schoolSlug}.${config.ROOT_DOMAIN}/api/v1`;
  }

  if (token) {
    reqConfig.headers['Authorization'] = `Bearer ${token}`;
  }

  return reqConfig;
});

// Response interceptor for token refresh & 401 handling
apiClient.interceptors.response.use(
  (res) => res,
  async (error) => {
    const originalRequest = error.config;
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
