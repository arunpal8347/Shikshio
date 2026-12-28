import React from 'react';
import { env } from '../config/env.js';

export function Footer() {
  return (
    <footer className="py-7 px-4 text-center text-xs text-slate-600 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 transition-colors">
      <div className="inline-flex items-center gap-2 mb-1.5">
        <img
          src={env.APP_LOGO}
          alt={env.APP_NAME}
          className="w-5 h-5 rounded object-contain bg-white p-0.5 border border-slate-200 dark:border-slate-700"
        />
        <span className="font-bold text-slate-900 dark:text-slate-100">{env.APP_NAME}</span>
        <span className="text-slate-400 dark:text-slate-500">• {env.APP_TAGLINE}</span>
      </div>
      <p>
        © {new Date().getFullYear()} {env.APP_NAME}. All rights reserved. •{' '}
        <span>Helpline: </span>
        <a
          href={`mailto:${env.APP_SUPPORT_EMAIL}`}
          className="font-semibold text-slate-800 dark:text-slate-200 hover:text-primary-600 dark:hover:text-blue-400 underline"
        >
          {env.APP_SUPPORT_EMAIL}
        </a>
        {' • '}
        <span>A product of </span>
        <a
          href={env.APP_PARENT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-slate-800 dark:text-slate-200 hover:text-primary-600 dark:hover:text-blue-400 underline"
        >
          {env.APP_PARENT_COMPANY}
        </a>
      </p>
    </footer>
  );
}
