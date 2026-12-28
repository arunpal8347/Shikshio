import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Rocket,
  MailCheck,
  Building2,
  ArrowRight,
  ExternalLink,
  CheckCircle2,
  Compass,
} from 'lucide-react';
import { env } from '../../config/env.js';
import { PublicLayout } from '../../components/PublicLayout.jsx';
import { Seo } from '../../components/Seo.jsx';
import { Reveal } from '../../components/Reveal.jsx';

const ONBOARDING_STEPS = [
  {
    num: '1',
    title: 'Choose Plan & Pick Subdomain',
    desc: `Visit Registration, pick your school's unique code (e.g. greenwood.${env.ROOT_DOMAIN}), and check real-time availability.`,
  },
  {
    num: '2',
    title: 'Instant Razorpay Activation',
    desc: 'Complete annual subscription payment securely. Your isolated school portal is provisioned immediately upon verification.',
  },
  {
    num: '3',
    title: 'Sign In via 6-Digit Gmail OTP',
    desc: 'Open your new school URL -> Admin Login, enter your registered Gmail, verify the 1-minute OTP, and access your setup wizard.',
  },
  {
    num: '4',
    title: 'Configure Razorpay, Classes & Import Students',
    desc: 'Upload your school logo, paste your Razorpay API keys for direct fee collection, and import students & teachers in minutes.',
  },
];

const PORTAL_ROLES = [
  { key: 'student', label: 'Student' },
  { key: 'parent', label: 'Parent' },
  { key: 'teacher', label: 'Teacher' },
  { key: 'accountant', label: 'Accountant' },
  { key: 'admin', label: 'School Admin' },
];

export function ContactPage() {
  const [slug, setSlug] = useState('');
  const [role, setRole] = useState('student');

  const port = window.location.port ? `:${window.location.port}` : '';
  const proto = window.location.protocol;
  const root = env.ROOT_DOMAIN === 'localhost' ? 'localhost' : env.ROOT_DOMAIN;

  const handleOpenPortal = (e) => {
    e.preventDefault();
    const clean = slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (!clean) return;
    window.location.href = `${proto}//${clean}.${root}${port}/login/${role}`;
  };

  return (
    <PublicLayout>
      <Seo
        title="Onboarding Guide & Portal Finder"
        path="/contact"
        description={`Go live with ${env.APP_NAME} in 4 simple steps or jump directly to your school's dedicated login portal.`}
      />
      <section className="bg-dot-grid border-b border-slate-200 dark:border-slate-800 py-14 sm:py-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center space-y-4 animate-fade-up">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-xs font-bold border border-blue-200 dark:border-blue-800">
            <Rocket className="w-3.5 h-3.5" />
            <span>Onboarding Guide &amp; School Portal Finder</span>
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Go Live in 4 Simple Steps
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl mx-auto">
            Whether you are launching a new school campus or finding your existing school portal,
            everything you need is right here.
          </p>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 grid lg:grid-cols-12 gap-8 items-start">
        {/* Left: 4-Step Onboarding Walkthrough */}
        <div className="lg:col-span-7 space-y-4">
          <Reveal>
            <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white mb-4">
              New School Onboarding Timeline
            </h2>
          </Reveal>
          {ONBOARDING_STEPS.map((st, idx) => (
            <Reveal key={st.num} delay={idx * 70}>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex items-start gap-4 hover:border-blue-400 dark:hover:border-blue-600 transition">
                <div className="w-9 h-9 rounded-xl bg-blue-600 text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                  {st.num}
                </div>
                <div className="space-y-1">
                  <h3 className="font-bold text-sm sm:text-base text-slate-900 dark:text-white">
                    {st.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {st.desc}
                  </p>
                </div>
              </div>
            </Reveal>
          ))}

          <Reveal delay={280}>
            <div className="bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <MailCheck className="w-6 h-6 text-blue-600 dark:text-blue-400 shrink-0" />
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Official Helpline &amp; Contact Support
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    School onboarding, billing help, or demo inquiry:{' '}
                    <a
                      href={`mailto:${env.APP_SUPPORT_EMAIL}`}
                      className="font-mono font-bold text-blue-700 dark:text-blue-300 underline"
                    >
                      {env.APP_SUPPORT_EMAIL}
                    </a>
                  </div>
                </div>
              </div>
              <a
                href={`mailto:${env.APP_SUPPORT_EMAIL}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shrink-0"
              >
                <span>Email Helpline</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </Reveal>

          <Reveal delay={320}>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Building2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Built by {env.APP_PARENT_COMPANY}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Learn more about {env.APP_PARENT_COMPANY} software products.
                  </div>
                </div>
              </div>
              <a
                href={env.APP_PARENT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition shrink-0"
              >
                <span>Visit {env.APP_PARENT_COMPANY}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </Reveal>
        </div>

        {/* Right: Quick School Subdomain Launcher */}
        <div className="lg:col-span-5 space-y-6">
          <Reveal delay={100}>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-7 shadow-lg space-y-5">
              <div className="flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800 flex items-center justify-center text-blue-600 dark:text-blue-400">
                  <Compass className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-base text-slate-900 dark:text-white">
                    Quick School Portal Finder
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Already registered? Jump directly to your school login.
                  </p>
                </div>
              </div>

              <form onSubmit={handleOpenPortal} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    School Code / Subdomain *
                  </label>
                  <div className="flex items-center border border-slate-300 dark:border-slate-700 rounded-xl overflow-hidden bg-slate-50 dark:bg-slate-950 focus-within:ring-2 focus-within:ring-blue-500">
                    <input
                      type="text"
                      required
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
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
                    Role
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {PORTAL_ROLES.map((r) => (
                      <button
                        key={r.key}
                        type="button"
                        onClick={() => setRole(r.key)}
                        className={`py-2 px-2 rounded-xl text-xs font-bold border transition ${
                          role === r.key
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl shadow-sm transition"
                >
                  <span>Open School Portal</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                  <MailCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Registering a new campus?</span>
                </span>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Create School</span>
                </Link>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </PublicLayout>
  );
}
