import React from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  KeyRound,
  Lock,
  Database,
  FileCheck2,
  Activity,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { env } from '../../config/env.js';
import { PublicLayout } from '../../components/PublicLayout.jsx';
import { Seo } from '../../components/Seo.jsx';
import { Reveal } from '../../components/Reveal.jsx';

const PILLARS = [
  {
    icon: Database,
    title: 'Strict Subdomain & DB Tenant Isolation',
    desc: 'Every school runs on its own subdomain and every database query executes inside an enforced school context—making cross-school data access impossible.',
  },
  {
    icon: KeyRound,
    title: 'Passwordless 6-Digit Gmail OTP (School Admin)',
    desc: 'School Admin accounts have zero reusable login passwords. Admins sign in via 6-digit Gmail OTP with 1-minute expiry, 60-second resend cooldown, and 5-attempt caps.',
  },
  {
    icon: Lock,
    title: 'AES-256-GCM Payment Credential Vault',
    desc: 'Each school’s Razorpay Key Secret and Webhook Secret are encrypted at rest using AES-256-GCM and never returned in plain text to any browser or API response.',
  },
  {
    icon: FileCheck2,
    title: 'Signed Webhooks & Tamper-Proof Orders',
    desc: 'Subscription prices and fee payment amounts are computed and verified server-side alongside HMAC-SHA256 Razorpay webhook signature checks.',
  },
  {
    icon: ShieldCheck,
    title: 'Role-Based Access Control (RBAC) & IDOR Guard',
    desc: 'Students and parents can only read their own linked records, teachers can only update assigned classes, and accountants cannot alter academic setup.',
  },
  {
    icon: Activity,
    title: 'Rate Limiting, NoSQL Sanitization & Image Checks',
    desc: 'Strict Zod `.strict()` schema validation, express-rate-limit burst throttling, and binary magic-byte inspection protect every API endpoint and upload.',
  },
];

const PIPELINE_STEPS = [
  { step: '01', title: 'Subdomain Tenant Resolver', detail: 'Maps <slug>.domain to verified School ID' },
  { step: '02', title: 'Rate Limit & Strict Schema', detail: 'Blocks brute-force bursts & unknown fields' },
  { step: '03', title: 'JWT TokenVersion + RBAC', detail: 'Verifies session & exact role permissions' },
  { step: '04', title: 'Scoped DB Query & Audit Log', detail: 'Enforces schoolId filter & records audit trail' },
];

export function SecurityPage() {
  return (
    <PublicLayout>
      <Seo
        title="Security & Isolation"
        path="/security"
        description={`Learn how ${env.APP_NAME} isolates every school's subdomain & MongoDB data, encrypts Razorpay keys with AES-256-GCM, and secures admins with 6-digit Gmail OTP.`}
      />
      <section className="bg-dot-grid border-b border-slate-200 dark:border-slate-800 py-14 sm:py-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center space-y-4 animate-fade-up">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-violet-50 dark:bg-violet-950 text-violet-700 dark:text-violet-300 text-xs font-bold border border-violet-200 dark:border-violet-800">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Enterprise Security Architecture</span>
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Designed to Keep Your Campus Data Isolated &amp; Safe
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl mx-auto">
            From encrypted Razorpay credentials to passwordless Gmail OTP admin authentication,
            {env.APP_NAME} enforces defense-in-depth at every layer.
          </p>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 space-y-16">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {PILLARS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <Reveal key={item.title} delay={idx * 60}>
                <div className="h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3 hover:-translate-y-1 hover:border-violet-400 dark:hover:border-violet-600 hover:shadow-lg transition-all duration-300">
                  <div className="w-11 h-11 rounded-xl bg-violet-50 dark:bg-violet-950 border border-violet-200 dark:border-violet-800 flex items-center justify-center text-violet-600 dark:text-violet-400">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">{item.title}</h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              </Reveal>
            );
          })}
        </div>

        {/* Request Security Lifecycle */}
        <Reveal>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-7 sm:p-10 space-y-8">
            <div className="max-w-2xl space-y-1.5">
              <span className="text-xs font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                Zero-Trust Request Pipeline
              </span>
              <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                How Every API Request Is Verified
              </h2>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {PIPELINE_STEPS.map((st, idx) => (
                <Reveal key={st.step} delay={idx * 80}>
                  <div className="h-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-extrabold text-blue-600 dark:text-blue-400">
                        STEP {st.step}
                      </span>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{st.title}</h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{st.detail}</p>
                  </div>
                </Reveal>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Instant session revocation (`tokenVersion`) invalidates all active tokens on logout-all or password reset.
              </p>
              <Link
                to="/register"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition"
              >
                <span>Launch Secure School Portal</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </Reveal>
      </section>
    </PublicLayout>
  );
}
