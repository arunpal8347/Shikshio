import React from 'react';
import { useLocation } from 'react-router-dom';
import { env } from '../../config/env.js';
import { Seo } from '../../components/Seo.jsx';
import { Footer } from '../../components/Footer.jsx';

export function CheckoutSuccess() {
  const location = useLocation();
  const result = location.state?.result;
  const school = result?.school;
  const admin = result?.admin;

  const schoolUrl = school?.url || (school?.slug
    ? `${window.location.protocol}//${school.slug}.${env.ROOT_DOMAIN}`
    : '#');

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090e1a] text-slate-900 dark:text-slate-100 flex flex-col justify-between transition-colors">
      <Seo title="Subscription Activated" path="/success" noIndex />
      <div className="flex-1 flex flex-col justify-center items-center px-4 py-12 animate-fade-up">
        <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 p-8 text-center">
          <div className="inline-flex p-4 bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 rounded-full mb-4 text-3xl">
            🎉
          </div>
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">Subscription Activated!</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">
            Your school <span className="font-semibold text-slate-900 dark:text-white">{school?.name || 'Portal'}</span> is now active on {env.APP_NAME}.
          </p>

          <div className="my-6 p-4 bg-slate-50 dark:bg-slate-950 rounded-xl text-left text-xs space-y-2 border border-slate-200 dark:border-slate-800">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Subdomain URL:</span>
              <a href={schoolUrl} className="font-semibold text-blue-600 dark:text-blue-400 hover:underline">
                {school?.slug}.{env.ROOT_DOMAIN}
              </a>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Admin Email (OTP Login):</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{admin?.email}</span>
            </div>
          </div>

          <a
            href={`${schoolUrl}/login/admin`}
            className="w-full block py-3 px-4 bg-blue-600 text-white font-bold text-sm rounded-xl hover:bg-blue-700 transition shadow-sm mb-3"
          >
            Open School Admin Portal (6-Digit Gmail OTP) →
          </a>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sign in with your email {admin?.email} using a passwordless 6-digit OTP sent via Gmail.
          </p>
        </div>
      </div>

      <Footer />
    </div>
  );
}
