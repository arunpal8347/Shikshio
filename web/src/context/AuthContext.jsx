import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../services/api.js';
import {
  getAuthItem,
  saveAuthSession,
  clearAuthStorage,
} from '../utils/authStorage.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const syncAuth = () => {
      const savedUser = getAuthItem('user');
      const savedMustChange = getAuthItem('must_change_password');
      const token = getAuthItem('access_token');

      if (savedUser && token) {
        const parsedUser = JSON.parse(savedUser);
        // Never restore school_admin / super_admin from localStorage across browser restarts
        if (
          (parsedUser.role === 'school_admin' || parsedUser.role === 'super_admin') &&
          !sessionStorage.getItem('access_token')
        ) {
          clearAuthStorage();
          setUser(null);
          setMustChangePassword(false);
        } else {
          setUser(parsedUser);
          setMustChangePassword(savedMustChange === 'true');
        }
      } else {
        setUser(null);
        setMustChangePassword(false);
      }
      setLoading(false);
    };

    syncAuth();
    window.addEventListener('auth:session-cleared', syncAuth);
    return () => window.removeEventListener('auth:session-cleared', syncAuth);
  }, []);

  const login = async (role, loginId, password) => {
    const res = await api.post('/auth/login', {
      role,
      loginId: loginId.trim(),
      password,
    });

    const data = res.data.data;
    const receivedUser = data.user;
    const needsPasswordChange = !!receivedUser?.mustChangePassword;

    saveAuthSession({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      user: receivedUser,
      mustChangePassword: needsPasswordChange,
    });

    setUser(receivedUser);
    setMustChangePassword(needsPasswordChange);

    return { user: receivedUser, mustChangePassword: needsPasswordChange };
  };

  const requestAdminOtp = async (email) => {
    const res = await api.post('/auth/admin-otp/request', { email: email.trim() });
    return res.data;
  };

  const verifyAdminOtp = async (email, otp) => {
    const res = await api.post('/auth/admin-otp/verify', { email: email.trim(), otp: otp.trim() });
    const data = res.data.data;
    saveAuthSession({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      user: data.user,
      mustChangePassword: false,
    });
    setUser(data.user);
    setMustChangePassword(false);
    return { user: data.user, mustChangePassword: false };
  };

  const requestSuperAdminOtp = async (email) => {
    const res = await api.post('/super-admin/auth/otp/request', { email: email.trim() });
    return res.data;
  };

  const verifySuperAdminOtp = async (email, otp) => {
    const res = await api.post('/super-admin/auth/otp/verify', { email: email.trim(), otp: otp.trim() });
    const data = res.data.data;
    saveAuthSession({
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
      user: data.user,
      mustChangePassword: false,
    });
    setUser(data.user);
    setMustChangePassword(false);
    return data.user;
  };

  const changePassword = async (oldPassword, newPassword) => {
    await api.post('/auth/change-password', {
      oldPassword,
      newPassword,
    });

    clearAuthStorage();
    setUser(null);
    setMustChangePassword(false);
  };

  const logout = async () => {
    const refreshToken = getAuthItem('refresh_token');
    const isSuperAdmin = user?.role === 'super_admin';
    try {
      await api.post(
        isSuperAdmin ? '/super-admin/auth/logout' : '/auth/logout',
        refreshToken ? { refreshToken } : {}
      );
    } catch {
      // Ignore network errors
    } finally {
      clearAuthStorage();
      setUser(null);
      setMustChangePassword(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role: user?.role,
        mustChangePassword,
        isAuthenticated: !!user && !mustChangePassword,
        isRestricted: !!user && mustChangePassword,
        loading,
        login,
        requestAdminOtp,
        verifyAdminOtp,
        requestSuperAdminOtp,
        verifySuperAdminOtp,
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
