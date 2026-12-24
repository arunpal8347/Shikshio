import React, { createContext, useContext, useMemo, useState, useEffect, useCallback } from 'react';
import { env } from '../config/env.js';

const SubdomainContext = createContext(null);

export function SubdomainProvider({ children }) {
  const subdomainState = useMemo(() => {
    const hostname = window.location.hostname.toLowerCase();
    const parts = hostname.split('.');

    let type = 'ROOT'; // 'SUPER_ADMIN' | 'REGISTER' | 'SCHOOL' | 'ROOT'
    let slug = null;

    const params = new URLSearchParams(window.location.search);
    const tenantParam = params.get('tenant');
    const modeParam = params.get('mode');

    if (parts[0] === env.ADMIN_SUBDOMAIN) {
      type = 'SUPER_ADMIN';
    } else if (modeParam === 'register' || parts[0] === env.REGISTER_SUBDOMAIN) {
      type = 'REGISTER';
    } else if (tenantParam) {
      type = 'SCHOOL';
      slug = tenantParam.toLowerCase();
    } else if (parts.length > 1 && parts[0] !== 'www' && parts[0] !== 'localhost' && parts[0] !== '127') {
      type = 'SCHOOL';
      slug = parts[0];
    } else {
      type = 'ROOT';
    }

    return { type, slug, hostname };
  }, []);

  const [schoolInfo, setSchoolInfo] = useState(null);

  const refreshSchoolInfo = useCallback(async () => {
    if (subdomainState.type !== 'SCHOOL') return;
    try {
      const resp = await fetch(`${env.API_URL}/auth/school-status`, { credentials: 'include' });
      const json = await resp.json();
      if (json?.success && json.data?.school) {
        setSchoolInfo(json.data.school);
      }
    } catch {
      // Ignore network errors on initial public status fetch
    }
  }, [subdomainState.type]);

  useEffect(() => {
    refreshSchoolInfo();
  }, [refreshSchoolInfo]);

  return (
    <SubdomainContext.Provider value={{ ...subdomainState, schoolInfo, refreshSchoolInfo }}>
      {children}
    </SubdomainContext.Provider>
  );
}

export function useSubdomain() {
  const ctx = useContext(SubdomainContext);
  if (!ctx) throw new Error('useSubdomain must be used within SubdomainProvider');
  return ctx;
}
