import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { storage } from '../services/storage.js';
import { config } from '../config/env.js';

const TenantContext = createContext(null);

export function TenantProvider({ children }) {
  const [schoolSlug, setSchoolSlug] = useState(null);
  const [schoolInfo, setSchoolInfo] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchSchoolInfo = useCallback(async (slug) => {
    if (!slug) {
      setSchoolInfo(null);
      return;
    }
    try {
      const baseUrl = `${config.DEFAULT_PROTOCOL}://${slug}.${config.ROOT_DOMAIN}/api/v1`;
      const res = await axios.get(`${baseUrl}/auth/school-status`, { timeout: 8000 });
      setSchoolInfo(res.data?.data?.school || { slug, name: slug });
    } catch {
      setSchoolInfo({ slug, name: slug });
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
    await storage.setItem('school_slug', cleanSlug);
    setSchoolSlug(cleanSlug);
    await fetchSchoolInfo(cleanSlug);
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
