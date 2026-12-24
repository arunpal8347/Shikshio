import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  CreditCard,
  CalendarCheck,
  GraduationCap,
  Contact,
  BookOpen,
  Wallet,
  FileSpreadsheet,
  ClipboardCheck,
  Smartphone,
  Bell,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { env } from '../../config/env.js';
import { PublicLayout } from '../../components/PublicLayout.jsx';
import { Seo } from '../../components/Seo.jsx';
import { Reveal } from '../../components/Reveal.jsx';

const CATEGORIES = [
  { id: 'all', label: 'All Modules' },
  { id: 'admin', label: 'School Admin' },
  { id: 'teacher', label: 'Teacher' },
  { id: 'finance', label: 'Accountant & Fees' },
  { id: 'family', label: 'Student & Parent' },
];

const ALL_FEATURES = [
  {
    icon: Building2,
    category: 'admin',
    title: 'Dedicated Subdomain & School Branding',
    desc: 'Every school runs on its own isolated portal URL with custom school logo reflected across web, mobile app, ID cards, and PDF fee receipts.',
    tag: 'Multi-Tenant',
  },
  {
    icon: FileSpreadsheet,
    category: 'admin',
    title: 'Auto Admission No, Bulk Excel & Promotion',
    desc: 'Automatically sequences Admission Numbers & Employee IDs, imports bulk students via sanitized Excel sheets, and promotes entire classes in one click.',
    tag: 'Admin Core',
  },
  {
    icon: CreditCard,
    category: 'finance',
    title: 'Direct Razorpay Fee Collection + PDF Receipts',
    desc: 'Schools configure their own Razorpay keys inside the dashboard. Fees go directly to the school account with sequential branded PDF receipts.',
    tag: 'Finance',
  },
  {
    icon: Wallet,
    category: 'finance',
    title: 'Teacher Payroll & Monthly Salary Slips',
    desc: 'Manage teacher base salaries, allowances, and monthly payout statuses while teachers inspect their salary history directly in their portal.',
    tag: 'Payroll',
  },
  {
    icon: CalendarCheck,
    category: 'teacher',
    title: 'Attendance Marking & Past-Month Calendar',
    desc: 'Assigned class teachers mark daily attendance fast with edit lock windows; students & parents browse color-coded past-month attendance calendars.',
    tag: 'Attendance',
  },
  {
    icon: ClipboardCheck,
    category: 'teacher',
    title: 'Text & Auto-Graded MCQ Homework',
    desc: 'Teachers assign written homework or multiple-choice quizzes. Students submit online and MCQ answers are evaluated automatically with scores.',
    tag: 'Academics',
  },
  {
    icon: GraduationCap,
    category: 'family',
    title: 'Online Results & Printable Report Cards',
    desc: 'Upload and update exam marks cleanly, auto-calculate totals, percentages, and letter grades, and download/print clean student report cards.',
    tag: 'Exams',
  },
  {
    icon: Contact,
    category: 'family',
    title: 'Digital Student ID Cards & 1 MB Photo Control',
    desc: 'Students upload passport photos capped at 1 MB with automatic deletion of previous cloud images, ready for clean isolated ID card printing.',
    tag: 'Identity',
  },
  {
    icon: BookOpen,
    category: 'teacher',
    title: 'Library Catalog, Issue & Return Tracking',
    desc: 'Maintain campus book inventory, track copies issued to students with due dates, and inspect active borrowings on web & mobile.',
    tag: 'Library',
  },
  {
    icon: Bell,
    category: 'admin',
    title: 'Smart Email Alerts & Notice Board',
    desc: 'Publish targeted notices for students, teachers, or parents. Automated email notifications fire on fee receipts and configurable events.',
    tag: 'Comms',
  },
  {
    icon: Smartphone,
    category: 'family',
    title: 'Mobile App + Synced Light & Dark Mode',
    desc: 'Companion React Native Expo mobile app and responsive web UI with persistent Light & Dark themes tuned for razor-sharp contrast.',
    tag: 'Cross-Platform',
  },
];

export function FeaturesPage() {
  const [activeCat, setActiveCat] = useState('all');

  const filtered =
    activeCat === 'all' ? ALL_FEATURES : ALL_FEATURES.filter((f) => f.category === activeCat);

  return (
    <PublicLayout>
      <Seo
        title="Features"
        path="/features"
        description={`Explore all school management modules in ${env.APP_NAME}: Excel student import, attendance calendar, Razorpay fee receipts, report cards, student ID cards, library & payroll.`}
      />
      <section className="bg-dot-grid border-b border-slate-200 dark:border-slate-800 py-14 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-center space-y-4 animate-fade-up">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 text-xs font-bold border border-blue-200 dark:border-blue-800">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Complete Feature Directory</span>
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Everything Inside {env.APP_NAME}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl mx-auto">
            Filter modules by role to see how administrators, teachers, accountants, students, and
            parents collaborate effortlessly.
          </p>

          {/* Animated Role Filter Pills */}
          <div className="flex flex-wrap justify-center gap-2 pt-4">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setActiveCat(c.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all duration-200 ${
                  activeCat === c.id
                    ? 'bg-blue-600 text-white shadow-sm scale-[1.02]'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <div key={activeCat} className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 animate-slide-tab">
          {filtered.map((item, idx) => {
            const Icon = item.icon;
            return (
              <Reveal key={item.title} delay={idx * 45}>
                <div className="h-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col justify-between space-y-4 hover:-translate-y-1 hover:border-blue-400 dark:hover:border-blue-600 hover:shadow-lg transition-all duration-300">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800 flex items-center justify-center text-blue-600 dark:text-blue-400">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {item.tag}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{item.title}</h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>

        {/* Next Page CTA */}
        <Reveal delay={120}>
          <div className="mt-14 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                All modules included in every plan
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
                No extra charges per student, per receipt, or per module.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/pricing"
                className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                See Annual Pricing
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition"
              >
                <span>Register Your School</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </Reveal>
      </section>
    </PublicLayout>
  );
}
