import React, { createContext, useContext, useState, useEffect } from 'react';
import { Alert } from 'react-native';
import { storage } from '../services/storage.js';
import { apiClient, registerSessionReplacedHandler } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadAuth() {
      try {
        const savedToken = await storage.getItem('access_token');
        const savedUser = await storage.getItem('auth_user');
        const savedMustChange = await storage.getItem('must_change_password');

        if (savedToken && savedUser) {
          setToken(savedToken);
          setUser(JSON.parse(savedUser));
          setMustChangePassword(savedMustChange === 'true');
        }
      } catch (err) {
        console.error('Failed to restore auth session', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadAuth();
    registerSessionReplacedHandler((warningMsg) => {
      setToken(null);
      setUser(null);
      setMustChangePassword(false);
      Alert.alert('Logged Out (Another Device)', warningMsg);
    });
    return () => registerSessionReplacedHandler(null);
  }, []);

  const login = async (role, loginId, password) => {
    const res = await apiClient.post('/auth/login', {
      role,
      loginId: loginId.trim(),
      password,
    });

    const data = res.data.data;
    const receivedToken = data.accessToken;
    const receivedUser = data.user;
    const needsPasswordChange = !!receivedUser?.mustChangePassword;

    await storage.setItem('access_token', receivedToken);
    if (data.refreshToken) {
      await storage.setItem('refresh_token', data.refreshToken);
    }
    await storage.setItem('auth_user', JSON.stringify(receivedUser));
    await storage.setItem('must_change_password', needsPasswordChange ? 'true' : 'false');

    setToken(receivedToken);
    setUser(receivedUser);
    setMustChangePassword(needsPasswordChange);

    return { user: receivedUser, mustChangePassword: needsPasswordChange };
  };

  const requestAdminOtp = async (email) => {
    const res = await apiClient.post('/auth/admin-otp/request', { email: email.trim() });
    return res.data;
  };

  const verifyAdminOtp = async (email, otp) => {
    const res = await apiClient.post('/auth/admin-otp/verify', { email: email.trim(), otp: otp.trim() });
    const data = res.data.data;
    await storage.setItem('access_token', data.accessToken);
    if (data.refreshToken) await storage.setItem('refresh_token', data.refreshToken);
    await storage.setItem('auth_user', JSON.stringify(data.user));
    await storage.setItem('must_change_password', 'false');
    setToken(data.accessToken);
    setUser(data.user);
    setMustChangePassword(false);
    return { user: data.user, mustChangePassword: false };
  };

  const changePassword = async (oldPassword, newPassword) => {
    await apiClient.post('/auth/change-password', {
      oldPassword,
      newPassword,
    });

    // Backend bumps tokenVersion and revokes tokens; sign out so user logs in with new password
    await storage.removeItem('access_token');
    await storage.removeItem('refresh_token');
    await storage.removeItem('auth_user');
    await storage.removeItem('must_change_password');
    setToken(null);
    setUser(null);
    setMustChangePassword(false);
  };

  const logout = async () => {
    const refreshToken = await storage.getItem('refresh_token');
    try {
      await apiClient.post('/auth/logout', refreshToken ? { refreshToken } : {});
    } catch {
      // Ignore network errors during logout
    } finally {
      await storage.removeItem('access_token');
      await storage.removeItem('refresh_token');
      await storage.removeItem('auth_user');
      await storage.removeItem('must_change_password');
      setToken(null);
      setUser(null);
      setMustChangePassword(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        mustChangePassword,
        isAuthenticated: !!token && !mustChangePassword,
        isRestricted: !!token && mustChangePassword,
        isLoading,
        login,
        requestAdminOtp,
        verifyAdminOtp,
        changePassword,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
