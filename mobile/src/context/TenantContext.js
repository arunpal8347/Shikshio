import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { storage } from '../services/storage.js';
import { config } from '../config/env.js';

const TenantContext = createContext(null);

async function verifySchoolSlugRemote(slug) {
  const baseUrl = `${config.DEFAULT_PROTOCOL}://${slug}.${config.ROOT_DOMAIN}/api/v1`;
  const res = await axios.get(`${baseUrl}/auth/school-status`, { timeout: 12000 });
  const school = res.data?.data?.school;
  if (!res.data?.success || res.data?.data?.tenantType !== 'school' || !school) {
    throw new Error('Invalid school code. No registered school found.');
  }
  return school;
}

export function TenantProvider({ children }) {
  const [schoolSlug, setSchoolSlug] = useState(null);
  const [schoolInfo, setSchoolInfo] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchSchoolInfo = useCallback(async (slug) => {
    if (!slug) {
      setSchoolInfo(null);
      return null;
    }
    try {
      const school = await verifySchoolSlugRemote(slug);
      setSchoolInfo(school);
      return school;
    } catch (err) {
      if (err.response?.status === 404) {
        await storage.removeItem('school_slug');
        setSchoolSlug(null);
        setSchoolInfo(null);
        return null;
      }
      setSchoolInfo({ slug, name: slug });
      return null;
    }
  }, []);

  useEffect(() => {
    async function loadSchool() {
      try {
        const saved = await storage.getItem('school_slug');
        if (saved) {
          setSchoolSlug(saved);
          await fetchSchoolInfo(saved);
        }
      } finally {
        setIsLoading(false);
      }
    }
    loadSchool();
  }, [fetchSchoolInfo]);

  const selectSchool = async (slug) => {
    const cleanSlug = slug.trim().toLowerCase();
    try {
      const school = await verifySchoolSlugRemote(cleanSlug);
      await storage.setItem('school_slug', cleanSlug);
      setSchoolSlug(cleanSlug);
      setSchoolInfo(school);
      return school;
    } catch (err) {
      const msg =
        err.response?.status === 404
          ? 'Invalid school code. No school exists with this code.'
          : err.response?.data?.message ||
            (err.code === 'ECONNABORTED' || !err.response
              ? 'Could not reach this school portal. Check the school code or internet connection.'
              : err.message || 'Invalid school code.');
      throw new Error(msg);
    }
  };

  const changeSchool = async () => {
    await storage.removeItem('school_slug');
    await storage.removeItem('access_token');
    await storage.removeItem('refresh_token');
    await storage.removeItem('auth_user');
    setSchoolSlug(null);
    setSchoolInfo(null);
  };

  const resolveMediaUrl = useCallback(
    (path) => {
      if (!path) return null;
      if (path.startsWith('http://') || path.startsWith('https://')) return path;
      if (!schoolSlug) return null;
      return `${config.DEFAULT_PROTOCOL}://${schoolSlug}.${config.ROOT_DOMAIN}${path}`;
    },
    [schoolSlug]
  );

  return (
    <TenantContext.Provider
      value={{
        schoolSlug,
        schoolInfo,
        resolveMediaUrl,
        refreshSchoolInfo: () => fetchSchoolInfo(schoolSlug),
        isLoading,
        selectSchool,
        changeSchool,
      }}
    >
      {children}
    </TenantContext.Provider>
  );
}

export function useTenant() {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error('useTenant must be used within TenantProvider');
  return ctx;
}
