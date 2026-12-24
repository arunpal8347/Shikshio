import React, { createContext, useContext, useMemo, useState, useEffect, useCallback } from 'react';
import { env } from '../config/env.js';

const SubdomainContext = createContext(null);

export function SubdomainProvider({ children }) {
  const subdomainState = useMemo(() => {
    const hostname = window.location.hostname.toLowerCase();
    const rootDomain = (env.ROOT_DOMAIN || 'localhost').toLowerCase();

    let type = 'ROOT'; // 'SUPER_ADMIN' | 'REGISTER' | 'SCHOOL' | 'ROOT'
    let slug = null;

    const params = new URLSearchParams(window.location.search);
    const tenantParam = params.get('tenant');
    const modeParam = params.get('mode');

    let sub = null;
    const rootSuffix = `.${rootDomain}`;
    if (hostname === rootDomain || hostname === `www.${rootDomain}` || hostname === 'localhost' || hostname === '127.0.0.1') {
      sub = null;
    } else if (hostname.endsWith(rootSuffix)) {
      sub = hostname.slice(0, hostname.length - rootSuffix.length);
    } else if (hostname.endsWith('.localhost')) {
      sub = hostname.slice(0, hostname.length - '.localhost'.length);
    }

    if (sub === env.ADMIN_SUBDOMAIN) {
      type = 'SUPER_ADMIN';
    } else if (modeParam === 'register' || sub === env.REGISTER_SUBDOMAIN) {
      type = 'REGISTER';
    } else if (tenantParam) {
      type = 'SCHOOL';
      slug = tenantParam.toLowerCase();
    } else if (sub && sub !== 'www') {
      type = 'SCHOOL';
      slug = sub;
    } else {
      type = 'ROOT';
    }

    return { type, slug, hostname };
  }, []);

  const [schoolInfo, setSchoolInfo] = useState(null);
  const [schoolNotFound, setSchoolNotFound] = useState(false);
  const [schoolLoading, setSchoolLoading] = useState(subdomainState.type === 'SCHOOL');

  const refreshSchoolInfo = useCallback(async () => {
    if (subdomainState.type !== 'SCHOOL') {
      setSchoolLoading(false);
      return;
    }
    try {
      const resp = await fetch(`${env.API_URL}/auth/school-status`, { credentials: 'include' });
      const json = await resp.json().catch(() => null);
      if (resp.status === 404 || !resp.ok || !json?.success || !json.data?.school) {
        setSchoolNotFound(true);
        setSchoolInfo(null);
      } else {
        setSchoolNotFound(false);
        setSchoolInfo(json.data.school);
      }
    } catch {
      // Network failure leaves current UI state intact without falsely marking school deleted
    } finally {
      setSchoolLoading(false);
    }
  }, [subdomainState.type]);

  useEffect(() => {
    refreshSchoolInfo();
  }, [refreshSchoolInfo]);

  return (
    <SubdomainContext.Provider value={{ ...subdomainState, schoolInfo, schoolNotFound, schoolLoading, refreshSchoolInfo }}>
      {children}
    </SubdomainContext.Provider>
  );
}

export function useSubdomain() {
  const ctx = useContext(SubdomainContext);
  if (!ctx) throw new Error('useSubdomain must be used within SubdomainProvider');
  return ctx;
}
