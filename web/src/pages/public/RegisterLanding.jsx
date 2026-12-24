import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { Sun, Moon, ArrowLeft } from 'lucide-react';
import { api } from '../../services/api.js';
import { env } from '../../config/env.js';
import { useTheme } from '../../context/ThemeContext.jsx';
import { Seo } from '../../components/Seo.jsx';
import { Footer } from '../../components/Footer.jsx';

export function RegisterLanding() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isDark, toggleTheme } = useTheme();
  const [plans, setPlans] = useState([]);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [loadingPlans, setLoadingPlans] = useState(true);

  // Form fields
  const [schoolName, setSchoolName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugAvailable, setSlugAvailable] = useState(null);
  const [slugChecking, setSlugChecking] = useState(false);
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminMobile, setAdminMobile] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [pincode, setPincode] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    async function loadPlans() {
      try {
        const res = await api.get('/register/plans');
        const planList = res.data.data || [];
        setPlans(planList);
        if (planList.length > 0) setSelectedPlan(planList[0]);
      } catch (err) {
        console.error('Failed to load plans', err);
      } finally {
        setLoadingPlans(false);
      }
    }
    loadPlans();
  }, []);

  // Slug live check debounced (POST /register/check-slug)
  useEffect(() => {
    const cleanSlug = slug.trim().toLowerCase();
    if (cleanSlug.length < 3) {
      setSlugAvailable(null);
      return;
    }

    const timer = setTimeout(async () => {
      setSlugChecking(true);
      try {
        const res = await api.post('/register/check-slug', { slug: cleanSlug });
        setSlugAvailable(res.data.data.available);
      } catch {
        setSlugAvailable(false);
      } finally {
        setSlugChecking(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [slug]);

  const autoGenerateSlug = (name) => {
    setSchoolName(name);
    const generated = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
    setSlug(generated);
  };

  const handleRegisterAndPay = async (e) => {
    e.preventDefault();
    setError('');

    if (slugAvailable === false) {
      setError('The chosen school subdomain is unavailable. Please choose another.');
      return;
    }

    if (!selectedPlan) {
      setError('Please select a subscription plan.');
      return;
    }

    setSubmitting(true);
    try {
      const orderRes = await api.post('/register/order', {
        schoolName,
        slug: slug.trim().toLowerCase(),
        adminName,
        adminEmail,
        adminMobile,
        address,
        city,
        state,
        pincode,
        planId: selectedPlan.id || selectedPlan._id,
      });

      const { orderId, amount, currency, keyId } = orderRes.data.data;

      const options = {
        key: keyId,
        amount: Math.round(amount * 100),
        currency,
        name: env.APP_NAME,
        description: `${selectedPlan.name} Subscription`,
        order_id: orderId,
        prefill: {
          name: adminName,
          email: adminEmail,
          contact: adminMobile,
        },
        handler: async (response) => {
          try {
            const verifyRes = await api.post('/register/verify', {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });

            navigate('/success', { state: { result: verifyRes.data.data } });
          } catch (verifyErr) {
            setError(verifyErr.response?.data?.message || 'Payment verification failed.');
          }
        },
        theme: { color: '#1e3a8a' },
      };

      if (window.Razorpay) {
        const rzp = new window.Razorpay(options);
        rzp.open();
      } else {
        setError('Payment gateway SDK not loaded. Please refresh the page.');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to initiate purchase');
    } finally {
      setSubmitting(false);
    }
  };

  const activePrice = selectedPlan?.effectivePrice ?? selectedPlan?.basePrice ?? '';

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#090e1a] text-slate-900 dark:text-slate-100 flex flex-col justify-between transition-colors duration-200">
      <Seo
        title="Register Your School"
        path="/register"
        description={`Register your school on ${env.APP_NAME}, choose your dedicated school subdomain, and activate all ERP & mobile app modules instantly.`}
      />
      <header className="bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 py-3.5 px-4 sm:px-8 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src={env.APP_LOGO} alt={env.APP_NAME} className="w-10 h-10 rounded-xl object-contain border border-slate-200 dark:border-slate-700 p-0.5 bg-white" />
            <div>
              <div className="text-xl font-extrabold text-slate-900 dark:text-white leading-tight">{env.APP_NAME}</div>
              <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">{env.APP_TAGLINE}</div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {location.pathname === '/register' && (
              <Link
                to="/"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Home</span>
              </Link>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-600" />}
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-12 flex-1 w-full animate-fade-up">
        <div className="text-center mb-10">
          {selectedPlan?.offerLabel && (
            <span className="px-3 py-1 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-semibold text-xs rounded-full border border-emerald-200 dark:border-emerald-800">
              {selectedPlan.offerLabel} • ₹{selectedPlan.effectivePrice}/{selectedPlan.durationDays} days
            </span>
          )}
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white mt-3">Launch Your School ERP in Minutes</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
            Dedicated school subdomain, multi-role dashboards, and direct-to-school Razorpay fee collections.
          </p>
        </div>

        {/* Plan Cards */}
        {loadingPlans ? (
          <div className="text-center text-sm text-slate-500 dark:text-slate-400 mb-8">Loading subscription plans...</div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4 mb-8">
            {plans.map((p) => {
              const planKey = p.id || p._id;
              const isSelected = (selectedPlan?.id || selectedPlan?._id) === planKey;
              return (
                <div
                  key={planKey}
                  onClick={() => setSelectedPlan(p)}
                  className={`p-6 rounded-2xl border cursor-pointer transition ${
                    isSelected
                      ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/40 ring-2 ring-blue-500'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900 dark:text-white">{p.name}</h3>
                      {p.offerLabel && <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">{p.offerLabel}</span>}
                    </div>
                    <div className="text-right">
                      {p.offerPrice && p.offerPrice < p.basePrice && (
                        <div className="text-xs line-through text-slate-400 dark:text-slate-500">₹{p.basePrice}</div>
                      )}
                      <div className="text-2xl font-extrabold text-slate-900 dark:text-white">₹{p.effectivePrice}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">/{p.durationDays} days</div>
                    </div>
                  </div>
                  <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                    {p.features?.map((f, i) => (
                      <span key={i} className="text-xs text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800">
                        ✓ {f}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Registration Form */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-6">School Details &amp; Subdomain</h2>

          {error && (
            <div className="mb-6 p-4 text-sm bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 rounded-xl">
              {error}
            </div>
          )}

          <form onSubmit={handleRegisterAndPay} className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">School Name *</label>
                <input
                  type="text"
                  required
                  value={schoolName}
                  onChange={(e) => autoGenerateSlug(e.target.value)}
                  placeholder="Greenwood International School"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:bg-white transition"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  School Subdomain *
                  {slugChecking && <span className="text-xs text-slate-400 ml-2">Checking...</span>}
                  {slugAvailable === true && <span className="text-xs text-emerald-600 font-semibold ml-2">✓ Available</span>}
                  {slugAvailable === false && <span className="text-xs text-rose-600 font-semibold ml-2">✗ Unavailable</span>}
                </label>
                <div className="flex">
                  <input
                    type="text"
                    required
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase())}
                    placeholder="greenwood-high"
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-l-lg focus:ring-2 focus:ring-primary-500 focus:bg-white transition"
                  />
                  <span className="inline-flex items-center px-3 text-xs bg-slate-100 border border-l-0 border-slate-300 rounded-r-lg text-slate-500">
                    .{env.ROOT_DOMAIN}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Admin Full Name *</label>
                <input
                  type="text"
                  required
                  value={adminName}
                  onChange={(e) => setAdminName(e.target.value)}
                  placeholder="Principal / Admin Name"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Admin Email (Login ID) *</label>
                <input
                  type="email"
                  required
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="admin@school.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Admin Mobile (10 digits) *</label>
                <input
                  type="tel"
                  required
                  pattern="\d{10}"
                  value={adminMobile}
                  onChange={(e) => setAdminMobile(e.target.value)}
                  placeholder="9876543210"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="School street address"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="New Delhi"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">State & Pincode</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                    placeholder="Delhi"
                    className="w-1/2 px-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value)}
                    placeholder="110001"
                    className="w-1/2 px-3 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="pt-4">
              <button
                type="submit"
                disabled={submitting || slugAvailable === false || !selectedPlan}
                className="w-full py-3.5 px-6 bg-primary-600 text-white font-bold text-base rounded-xl hover:bg-primary-700 transition shadow-lg disabled:opacity-50"
              >
                {submitting ? 'Preparing Checkout...' : `Pay ₹${activePrice} & Activate School`}
              </button>
            </div>
          </form>
        </div>
      </main>

      <Footer />
    </div>
  );
}
