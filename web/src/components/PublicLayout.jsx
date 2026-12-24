import React, { useState, useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Sun,
  Moon,
  LogIn,
  Menu,
  X,
  ArrowRight,
  School,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { env } from '../config/env.js';
import { useTheme } from '../context/ThemeContext.jsx';
import { Footer } from './Footer.jsx';

const NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'Features', to: '/features' },
  { label: 'Pricing', to: '/pricing' },
  { label: 'Security', to: '/security' },
  { label: 'Contact & Guide', to: '/contact' },
];

const LOGIN_ROLES = [
  { key: 'student', label: 'Student' },
  { key: 'parent', label: 'Parent' },
  { key: 'teacher', label: 'Teacher' },
  { key: 'accountant', label: 'Accountant' },
  { key: 'admin', label: 'School Admin' },
];

/**
 * Shared chrome for all public marketing & onboarding pages.
 * Uses solid crisp surfaces in Dark Mode (no blurry overlays or hidden text)
 * and never exposes any Super Admin routes or links.
 */
export function PublicLayout({ children, openLoginSignal = 0 }) {
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [schoolSlug, setSchoolSlug] = useState('');
  const [selectedRole, setSelectedRole] = useState('student');

  const port = window.location.port ? `:${window.location.port}` : '';
  const proto = window.location.protocol;
  const root = env.ROOT_DOMAIN === 'localhost' ? 'localhost' : env.ROOT_DOMAIN;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (openLoginSignal > 0) {
      setLoginModalOpen(true);
    }
  }, [openLoginSignal]);

  const handleGoToSchoolLogin = (e) => {
    e.preventDefault();
    const clean = schoolSlug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!clean) return;
    window.location.href = `${proto}//${clean}.${root}${port}/login/${selectedRole}`;
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090e1a] text-slate-900 dark:text-slate-100 flex flex-col justify-between transition-colors duration-200">
      {/* Crisp Solid Sticky Header (No blur over dark backgrounds) */}
      <header className="bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-40 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 group shrink-0">
            <img
              src={env.APP_LOGO}
              alt={env.APP_NAME}
              className="w-10 h-10 rounded-xl object-contain border border-slate-200 dark:border-slate-700 bg-white p-0.5 transition-transform duration-300 group-hover:scale-105"
            />
            <div>
              <div className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white leading-tight tracking-tight">
                {env.APP_NAME}
              </div>
              <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                {env.APP_TAGLINE}
              </div>
            </div>
          </Link>

          {/* Desktop Multi-Page Navigation */}
          <nav className="hidden lg:flex items-center gap-1">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `px-3.5 py-2 rounded-xl text-xs font-bold transition-all duration-200 ${
                    isActive
                      ? 'bg-blue-50 dark:bg-blue-950/80 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-900 border border-transparent'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="Switch Light / Dark theme"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
              <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>
            </button>

            <button
              type="button"
              onClick={() => setLoginModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              <LogIn className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>Login</span>
            </button>

            <Link
              to="/register"
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 rounded-xl shadow-sm transition-all duration-200 hover:-translate-y-0.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Get Started</span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Slide-Down Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-3 space-y-1.5 animate-fade-in">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `block px-3.5 py-2.5 rounded-xl text-sm font-bold transition ${
                    isActive
                      ? 'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <Link
              to="/register"
              className="flex items-center justify-center gap-2 mt-2 py-2.5 bg-blue-600 text-white text-sm font-bold rounded-xl"
            >
              <span>Register Your School</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      <Footer />

      {/* Crisp School Portal Login Modal (Only School Roles — Zero Super Admin references) */}
      {loginModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setLoginModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-6 space-y-5 animate-fade-up"
          >
            <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-3">
                <img
                  src={env.APP_LOGO}
                  alt={env.APP_NAME}
                  className="w-9 h-9 rounded-xl object-contain bg-white p-0.5 border border-slate-200 dark:border-slate-700"
                />
                <div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-1.5">
                    <School className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    School Portal Login
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Enter your school subdomain code to continue
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLoginModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleGoToSchoolLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  School Code / Subdomain *
                </label>
                <div className="flex items-center border border-slate-300 dark:border-slate-700 rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-950 focus-within:ring-2 focus-within:ring-blue-500">
                  <input
                    type="text"
                    required
                    value={schoolSlug}
                    onChange={(e) => setSchoolSlug(e.target.value)}
                    placeholder="e.g. greenwood"
                    className="flex-1 px-3.5 py-2.5 text-sm bg-transparent text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none"
                  />
                  <span className="px-3 py-2.5 text-xs font-mono text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-l border-slate-200 dark:border-slate-700">
                    .{root}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Select Your Role
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {LOGIN_ROLES.map((r) => (
                    <button
                      key={r.key}
                      type="button"
                      onClick={() => setSelectedRole(r.key)}
                      className={`py-2 px-2 rounded-xl text-xs font-bold border transition ${
                        selectedRole === r.key
                          ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                          : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>School Admins sign in with 6-digit Gmail OTP; staff &amp; families use their portal ID.</span>
              </div>

              <div className="flex justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setLoginModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 text-white rounded-xl shadow-sm transition"
                >
                  <span>Continue to Login</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
