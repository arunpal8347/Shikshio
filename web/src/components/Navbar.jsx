import React from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useSubdomain } from '../context/SubdomainContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { env } from '../config/env.js';

export function Navbar({ title, onMenuClick }) {
  const { user, logout } = useAuth();
  const { schoolInfo } = useSubdomain();
  const { isDark, toggleTheme } = useTheme();

  const logoSrc = schoolInfo?.logo || env.APP_LOGO;
  const logoAlt = schoolInfo?.name || env.APP_NAME;

  return (
    <header className="bg-white border-b border-slate-200 sticky top-0 z-30 px-4 lg:px-6 py-3 lg:py-4 flex items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        {onMenuClick && (
          <button
            type="button"
            onClick={onMenuClick}
            className="lg:hidden p-2 -ml-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 shrink-0"
            aria-label="Open menu"
          >
            ☰
          </button>
        )}
        <img
          src={logoSrc}
          alt={logoAlt}
          className="w-10 h-10 rounded-xl object-contain border border-slate-200 bg-white p-0.5 shrink-0 shadow-xs"
        />
        <div className="min-w-0">
          <h1 className="text-base sm:text-xl font-bold text-slate-900 truncate flex items-center gap-2">
            <span className="truncate">{schoolInfo?.name ? `${schoolInfo.name} — ${env.APP_NAME}` : (title || env.APP_NAME)}</span>
            {schoolInfo?.logo && (
              <img src={env.APP_LOGO} alt={env.APP_NAME} title={env.APP_NAME} className="w-5 h-5 rounded object-contain hidden sm:inline-block" />
            )}
          </h1>
          {user ? (
            <p className="text-[11px] sm:text-xs text-slate-500 truncate">
              Signed in as <span className="font-semibold text-slate-700">{user.name || user.email}</span> ({user.role})
            </p>
          ) : (
            <p className="text-[11px] text-slate-500 truncate">{env.APP_TAGLINE}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={toggleTheme}
          className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition"
          title="Switch Light / Dark theme"
        >
          {isDark ? '☀️ Light' : '🌙 Dark'}
        </button>
        {user && (
          <button
            onClick={logout}
            className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition"
          >
            Logout
          </button>
        )}
      </div>
    </header>
  );
}
