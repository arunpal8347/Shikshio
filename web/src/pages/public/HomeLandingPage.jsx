import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CreditCard,
  CalendarCheck,
  GraduationCap,
  Contact,
  BookOpen,
  ShieldCheck,
  Smartphone,
  Wallet,
  CheckCircle2,
  Lock,
  Sparkles,
  Users,
  FileSpreadsheet,
  KeyRound,
} from 'lucide-react';
import { env } from '../../config/env.js';
import { PublicLayout } from '../../components/PublicLayout.jsx';
import { Seo } from '../../components/Seo.jsx';
import { Reveal, AnimatedCounter } from '../../components/Reveal.jsx';

const PREVIEW_TABS = [
  {
    key: 'admin',
    label: 'School Admin',
    badge: 'Passwordless 6-Digit Gmail OTP',
    accent: 'text-blue-600 dark:text-blue-400',
    stats: [
      { label: 'Active Students', value: '1,240' },
      { label: 'Fee Collected', value: '₹18.4L' },
      { label: 'Pending Dues', value: '₹1.2L' },
    ],
    highlights: [
      'Auto Admission No & 1-Click Class Promotion',
      'Direct Razorpay Settlement (AES-256 Encrypted)',
      'School Branding Logo & Printed ID Cards',
    ],
  },
  {
    key: 'teacher',
    label: 'Teacher',
    badge: 'Class & Subject Workspace',
    accent: 'text-emerald-600 dark:text-emerald-400',
    stats: [
      { label: 'Assigned Class', value: 'Grade 10 A' },
      { label: 'Today Present', value: '38 / 40' },
      { label: 'MCQ Quizzes', value: '4 Active' },
    ],
    highlights: [
      'Mark Attendance in 10 Seconds per Class',
      'Auto-Graded MCQ & Text Homework Assignments',
      'Upload & Edit Exam Marks + View Salary Slips',
    ],
  },
  {
    key: 'student',
    label: 'Student',
    badge: 'Web + Android & iOS App',
    accent: 'text-violet-600 dark:text-violet-400',
    stats: [
      { label: 'Attendance', value: '94.5%' },
      { label: 'Term Grade', value: 'A+' },
      { label: 'Issued Books', value: '2 Books' },
    ],
    highlights: [
      'Full Past-Month Attendance Calendar View',
      'Instant Report Cards & Fee Receipt PDFs',
      'Official School ID Card Photo (1 MB Auto-Clean)',
    ],
  },
  {
    key: 'parent',
    label: 'Parent',
    badge: 'Multi-Child Single Login',
    accent: 'text-amber-600 dark:text-amber-400',
    stats: [
      { label: 'Linked Children', value: '2 Siblings' },
      { label: 'Fee Status', value: 'Paid ✓' },
      { label: 'Next Exam', value: 'May 12' },
    ],
    highlights: [
      'Switch Between Siblings in One Tap',
      'Pay Fees Directly via School Razorpay Checkout',
      'Track Daily Attendance, Notices & Results',
    ],
  },
];

const TICKER_ITEMS = [
  { icon: Building2, text: 'Dedicated School Subdomain' },
  { icon: KeyRound, text: '6-Digit Gmail OTP Admin Auth' },
  { icon: CreditCard, text: 'Direct-to-School Razorpay Fees' },
  { icon: CalendarCheck, text: 'Monthly Attendance Calendar' },
  { icon: Contact, text: 'Printable Student ID Cards' },
  { icon: GraduationCap, text: 'Report Cards & Mark Editing' },
  { icon: BookOpen, text: 'Library & MCQ Homework' },
  { icon: Wallet, text: 'Teacher Payroll & Slips' },
  { icon: Smartphone, text: 'Expo Android & iOS App' },
];

const ROLE_CARDS = [
  {
    icon: ShieldCheck,
    role: 'School Admin & Principal',
    color: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800',
    points: ['OTP-only secure sign-in', 'Bulk Excel student import', 'Branding logo & Razorpay setup'],
  },
  {
    icon: Users,
    role: 'Teachers & Faculty',
    color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950 border-emerald-200 dark:border-emerald-800',
    points: ['Daily attendance marking', 'Text & MCQ homework', 'Exam marks & salary slips'],
  },
  {
    icon: Wallet,
    role: 'Accountants & Finance',
    color: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950 border-amber-200 dark:border-amber-800',
    points: ['Offline cash/UPI/card receipts', 'Sequential PDF fee receipts', 'Payroll & fee collection reports'],
  },
  {
    icon: GraduationCap,
    role: 'Students & Parents',
    color: 'text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950 border-violet-200 dark:border-violet-800',
    points: ['Past-month attendance calendar', 'Online fee pay + PDF receipts', 'Sibling switching & ID card'],
  },
];

export function HomeLandingPage() {
  const [loginSignal, setLoginSignal] = useState(0);
  const [activeTabIdx, setActiveTabIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);

  const root = env.ROOT_DOMAIN === 'localhost' ? 'localhost' : env.ROOT_DOMAIN;

  useEffect(() => {
    if (!autoPlay) return;
    const timer = setInterval(() => {
      setActiveTabIdx((prev) => (prev + 1) % PREVIEW_TABS.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [autoPlay]);

  const activePreview = PREVIEW_TABS[activeTabIdx];

  return (
    <PublicLayout openLoginSignal={loginSignal}>
      <Seo
        path="/"
        description={`${env.APP_NAME}: ${env.APP_TAGLINE} Multi-tenant School ERP SaaS with isolated school subdomains, 6-digit Gmail OTP admin security, direct Razorpay fees, attendance calendars & mobile app.`}
      />
      {/* Hero Section with Crisp Dot-Grid Surface (Zero blur) */}
      <section className="relative bg-dot-grid border-b border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-20 grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left Hero Copy */}
          <div className="lg:col-span-6 space-y-6 animate-fade-up">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-xs font-bold border border-blue-200 dark:border-blue-800">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Multi-Tenant School ERP • Web + Mobile App</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 dark:text-white leading-[1.15] tracking-tight">
              {env.APP_NAME}:{' '}
              <span className="text-blue-600 dark:text-blue-400">{env.APP_TAGLINE}</span>
            </h1>

            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Launch your school&apos;s own isolated subdomain in minutes. Run admissions, attendance
              calendars, direct Razorpay fee collection, online results, printable ID cards,
              library, and payroll from one crisp workspace.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-6 py-3.5 bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 text-white text-sm font-bold rounded-xl shadow-md transition-all duration-200 hover:-translate-y-0.5"
              >
                <Sparkles className="w-4 h-4" />
                <span>Register Your School</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              <button
                type="button"
                onClick={() => setLoginSignal((n) => n + 1)}
                className="inline-flex items-center gap-2 px-6 py-3.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-bold rounded-xl transition-all duration-200"
              >
                <span>School Portal Login</span>
              </button>
            </div>

            {/* Trust Highlights */}
            <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                  <AnimatedCounter target={100} suffix="%" />
                </div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Tenant Data Isolation
                </div>
              </div>
              <div>
                <div className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                  <AnimatedCounter target={5} /> Roles
                </div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Dedicated Dashboards
                </div>
              </div>
              <div>
                <div className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white">
                  ₹<AnimatedCounter target={0} />
                </div>
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Per-Student Hidden Fee
                </div>
              </div>
            </div>
          </div>

          {/* Right Interactive Animated Workspace Preview (Crisp Solid Cards — Zero Blur) */}
          <div className="lg:col-span-6 animate-fade-up" style={{ animationDelay: '120ms' }}>
            <div className="animate-float-slow bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden">
              {/* Mock Browser Bar */}
              <div className="bg-slate-100 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                </div>
                <div className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                  <Lock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  <span>yourschool.{root}</span>
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  Live Preview
                </span>
              </div>

              {/* Interactive Role Tabs */}
              <div className="px-4 pt-4 flex flex-wrap gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-3">
                {PREVIEW_TABS.map((tab, idx) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => {
                      setAutoPlay(false);
                      setActiveTabIdx(idx);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      idx === activeTabIdx
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Tab Content Panel */}
              <div key={activePreview.key} className="p-5 sm:p-6 space-y-5 animate-slide-tab">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <img
                      src={env.APP_LOGO}
                      alt={env.APP_NAME}
                      className="w-11 h-11 rounded-xl object-contain bg-white p-1 border border-slate-200 dark:border-slate-700"
                    />
                    <div>
                      <div className="font-bold text-sm text-slate-900 dark:text-white">
                        {activePreview.label} Workspace
                      </div>
                      <div className={`text-xs font-semibold ${activePreview.accent}`}>
                        {activePreview.badge}
                      </div>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    Active Portal
                  </span>
                </div>

                {/* Sharp Metric Cards */}
                <div className="grid grid-cols-3 gap-2.5">
                  {activePreview.stats.map((st) => (
                    <div
                      key={st.label}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                    >
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {st.label}
                      </div>
                      <div className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white mt-0.5">
                        {st.value}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Feature Checklist */}
                <div className="space-y-2">
                  {activePreview.highlights.map((h) => (
                    <div
                      key={h}
                      className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-3.5 py-2.5"
                    >
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{h}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Smooth Infinite Feature Ticker */}
      <section className="bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 py-4 overflow-hidden">
        <div className="animate-marquee gap-4 items-center">
          {[...TICKER_ITEMS, ...TICKER_ITEMS].map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={`${item.text}-${idx}`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 shrink-0"
              >
                <Icon className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>{item.text}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Role Ecosystem Overview */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 space-y-10">
        <Reveal>
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Built for Every Campus Stakeholder
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
              One Platform, Five Specialized Portals
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Every user logs into a focused workspace with strict role permissions and clean dark/light mode support.
            </p>
          </div>
        </Reveal>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {ROLE_CARDS.map((card, i) => {
            const Icon = card.icon;
            return (
              <Reveal key={card.role} delay={i * 80}>
                <div className="h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 hover:-translate-y-1 hover:shadow-lg transition-all duration-300">
                  <div className={`w-11 h-11 rounded-xl border flex items-center justify-center ${card.color}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">{card.role}</h3>
                  <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
                    {card.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Reveal>
            );
          })}
        </div>
      </section>

      {/* Explore Dedicated Pages Hub */}
      <section className="bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
          <Reveal>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  Explore {env.APP_NAME} in Detail
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                  Dive deeper into each module, transparent pricing, and our security architecture.
                </p>
              </div>
              <Link
                to="/register"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline"
              >
                <span>Ready to go live? Register your school</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </Reveal>

          <div className="grid md:grid-cols-3 gap-6">
            <Reveal delay={0}>
              <Link
                to="/features"
                className="group block h-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3 hover:border-blue-500 dark:hover:border-blue-500 hover:-translate-y-1 transition-all duration-300"
              >
                <FileSpreadsheet className="w-7 h-7 text-blue-600 dark:text-blue-400" />
                <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition">
                  Full Feature Directory →
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Filter modules by role: Excel bulk import, attendance calendar, Razorpay receipts,
                  report cards, ID cards, library &amp; payroll.
                </p>
              </Link>
            </Reveal>

            <Reveal delay={90}>
              <Link
                to="/pricing"
                className="group block h-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3 hover:border-emerald-500 dark:hover:border-emerald-500 hover:-translate-y-1 transition-all duration-300"
              >
                <CreditCard className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition">
                  Annual Plans &amp; FAQ →
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Live database pricing, unlimited students and teachers, zero hidden fees, and
                  complete comparison answers.
                </p>
              </Link>
            </Reveal>

            <Reveal delay={180}>
              <Link
                to="/security"
                className="group block h-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3 hover:border-violet-500 dark:hover:border-violet-500 hover:-translate-y-1 transition-all duration-300"
              >
                <ShieldCheck className="w-7 h-7 text-violet-600 dark:text-violet-400" />
                <h3 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-violet-400 transition">
                  Security &amp; Tenant Isolation →
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Learn how AES-256-GCM key encryption, Gmail OTP auth, rate limiting, and strict
                  subdomain isolation protect your school.
                </p>
              </Link>
            </Reveal>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
