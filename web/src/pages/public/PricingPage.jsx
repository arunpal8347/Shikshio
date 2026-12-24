import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronDown,
  CreditCard,
  ArrowRight,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { api } from '../../services/api.js';
import { env } from '../../config/env.js';
import { PublicLayout } from '../../components/PublicLayout.jsx';
import { Seo } from '../../components/Seo.jsx';
import { Reveal } from '../../components/Reveal.jsx';

const FAQS = [
  {
    q: 'Are there any per-student or per-teacher hidden fees?',
    a: 'No. Every subscription plan covers unlimited students, unlimited teachers, and all modules—attendance, exams, fees, library, payroll, and mobile app.',
  },
  {
    q: 'Where do student fee payments go when parents pay online?',
    a: 'Directly to your school’s own Razorpay account. You enter your own Razorpay Key ID, Key Secret, and Webhook Secret inside School Settings, encrypted with AES-256-GCM.',
  },
  {
    q: 'How do School Admins sign in securely without a password?',
    a: `${env.APP_NAME} enforces passwordless 6-digit Gmail OTP verification for School Admins with 1-minute OTP expiry, 60-second resend cooldown, and brute-force protection.`,
  },
  {
    q: 'Can we renew our yearly subscription from inside our portal?',
    a: 'Yes. Even if a school subscription expires, the School Admin can log in via OTP to renew immediately—keeping every historical student record, receipt, and exam result intact.',
  },
];

export function PricingPage() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openFaq, setOpenFaq] = useState(0);

  useEffect(() => {
    api
      .get('/register/plans')
      .then((res) => setPlans(res.data?.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <PublicLayout>
      <Seo
        title="Pricing & FAQ"
        path="/pricing"
        description={`Simple annual licensing for ${env.APP_NAME}. Unlimited students, unlimited teachers, direct Razorpay fee settlement and zero per-student hidden charges.`}
      />
      <section className="bg-dot-grid border-b border-slate-200 dark:border-slate-800 py-14 sm:py-20">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 text-center space-y-4 animate-fade-up">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-bold border border-emerald-200 dark:border-emerald-800">
            <CreditCard className="w-3.5 h-3.5" />
            <span>Transparent Annual Licensing</span>
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Simple Pricing, Unlimited Growth
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl mx-auto">
            One annual plan per school. Add 100 or 10,000 students without paying extra per seat.
          </p>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14 space-y-16">
        {/* Live Plans Grid */}
        {loading ? (
          <div className="grid sm:grid-cols-2 gap-6 max-w-4xl mx-auto">
            {[0, 1].map((n) => (
              <div
                key={n}
                className="h-80 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse p-8"
              />
            ))}
          </div>
        ) : plans.length === 0 ? (
          <div className="max-w-xl mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center space-y-4">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              View live plans directly on our School Registration page.
            </p>
            <Link
              to="/register"
              className="inline-flex items-center gap-1.5 px-6 py-3 bg-blue-600 text-white text-xs font-bold rounded-xl"
            >
              <span>Open Registration &amp; Plans</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div
            className={`grid gap-6 mx-auto ${
              plans.length === 1 ? 'max-w-md' : 'md:grid-cols-2 max-w-4xl'
            }`}
          >
            {plans.map((p, idx) => {
              const eff = p.effectivePrice ?? p.basePrice;
              const hasOffer = p.offerPrice != null && p.offerPrice < p.basePrice;
              return (
                <Reveal key={p.id || p._id} delay={idx * 90}>
                  <div className="h-full bg-white dark:bg-slate-900 border-2 border-blue-600 dark:border-blue-500 rounded-3xl p-7 shadow-xl flex flex-col justify-between space-y-6 hover:-translate-y-1 transition-all duration-300">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
                          {p.name}
                        </h2>
                        {p.offerLabel && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold uppercase">
                            <Sparkles className="w-3 h-3" />
                            {p.offerLabel}
                          </span>
                        )}
                      </div>

                      <div className="flex items-baseline gap-2.5">
                        <span className="text-4xl font-extrabold text-blue-700 dark:text-blue-400">
                          ₹{Number(eff).toLocaleString('en-IN')}
                        </span>
                        {hasOffer && (
                          <span className="text-sm line-through text-slate-400 dark:text-slate-500">
                            ₹{Number(p.basePrice).toLocaleString('en-IN')}
                          </span>
                        )}
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                          / {p.durationDays} days
                        </span>
                      </div>

                      <ul className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                        {(p.features || []).map((feat) => (
                          <li key={feat} className="flex items-start gap-2.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <Link
                      to="/register"
                      className="flex items-center justify-center gap-2 py-3 px-5 bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 text-white text-sm font-bold rounded-xl shadow-md transition"
                    >
                      <span>Register with {p.name}</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </Reveal>
              );
            })}
          </div>
        )}

        {/* Included Guarantee Strip */}
        <Reveal>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  100% Direct School Fee Collections
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  We charge zero commission on student tuition or exam fees collected through your Razorpay account.
                </div>
              </div>
            </div>
            <Link
              to="/security"
              className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
            >
              Read Security Architecture →
            </Link>
          </div>
        </Reveal>

        {/* Interactive FAQ Accordion */}
        <div className="max-w-3xl mx-auto space-y-6">
          <Reveal>
            <div className="text-center space-y-1">
              <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white">
                Frequently Asked Questions
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Clear answers before you launch your school subdomain.
              </p>
            </div>
          </Reveal>

          <div className="space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <Reveal key={item.q} delay={idx * 50}>
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left font-bold text-sm text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800/60 transition"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-300 ${
                          isOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-3 animate-fade-in">
                        {item.a}
                      </div>
                    )}
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
