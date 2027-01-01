import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { env } from '../config/env.js';

export function Sidebar({ items = [], isOpen = false, onClose }) {
  const location = useLocation();
  const { user } = useAuth();

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-slate-900 text-white h-screen overflow-y-auto flex flex-col justify-between shrink-0 transform transition-transform duration-200 ease-in-out lg:sticky lg:top-0 lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 overflow-y-auto">
          <div className="mb-4 px-3 py-2.5 bg-slate-800/70 rounded-xl flex items-center gap-2.5">
            <img
              src={env.APP_LOGO}
              alt={env.APP_NAME}
              className="w-9 h-9 rounded-lg object-contain bg-white p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-white leading-tight truncate">{env.APP_NAME}</div>
              <div className="text-[10px] text-emerald-300 truncate">{env.APP_TAGLINE}</div>
            </div>
          </div>

          <div className="mb-5 px-3 py-2 border-b border-slate-800 flex items-center justify-between">
            <div>
              <div className="text-xs font-medium uppercase tracking-wider text-slate-400">Portal</div>
              <div className="text-base font-bold text-white capitalize">{user?.role?.replace('_', ' ')}</div>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Close navigation"
              >
                ✕
              </button>
            )}
          </div>

          <nav className="space-y-1">
            {items.map((item) => {
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => onClose && onClose()}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                    isActive
                      ? 'bg-primary-600 text-white font-semibold'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <span>{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-800 text-[11px] text-slate-400">
          <div>{env.APP_NAME} Cloud ERP</div>
          <div>A product of {env.APP_PARENT_COMPANY}</div>
        </div>
      </aside>
    </>
  );
}
