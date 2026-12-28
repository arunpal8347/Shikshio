import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSubdomain } from '../../context/SubdomainContext.jsx';
import { api } from '../../services/api.js';
import { env } from '../../config/env.js';
import { consumeSessionWarning } from '../../utils/authStorage.js';
import { Footer } from '../../components/Footer.jsx';

const ROLE_CONFIGS = {
  admin: { role: 'school_admin', title: 'School Admin Login', isMobile: false, placeholder: 'admin@school.com' },
  teacher: { role: 'teacher', title: 'Teacher Login', isMobile: true, placeholder: 'Mobile number (e.g. 9876543210)' },
  student: { role: 'student', title: 'Student Login', isMobile: true, placeholder: 'Mobile number (e.g. 9876543210)' },
  parent: { role: 'parent', title: 'Parent Login', isMobile: true, placeholder: 'Registered mobile number' },
  accountant: { role: 'accountant', title: 'Accountant Login', isMobile: false, placeholder: 'accountant@school.com' },
};

export function RoleLogin() {
  const { roleKey } = useParams();
  const navigate = useNavigate();
  const { login, requestAdminOtp, verifyAdminOtp } = useAuth();
  const { slug } = useSubdomain();

  const config = ROLE_CONFIGS[roleKey] || ROLE_CONFIGS.admin;
  const isAdminOtpOnly = config.role === 'school_admin';

  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [otpNotice, setOtpNotice] = useState('');
  const [error, setError] = useState(() => consumeSessionWarning());
  const [loading, setLoading] = useState(false);
  const [schoolInfo, setSchoolInfo] = useState(null);

  useEffect(() => {
    api.get('/auth/school-status')
      .then((res) => setSchoolInfo(res.data.data?.school || null))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!otpSent || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpSent, secondsLeft]);

  if (schoolInfo && ['paused', 'suspended'].includes(schoolInfo.status)) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
        <div className="flex-1 flex flex-col justify-center items-center px-4">
          <div className="max-w-md w-full bg-white rounded-2xl shadow-lg border border-slate-200 p-8 text-center">
            <div className="text-3xl mb-3">⚠️</div>
            <h2 className="text-xl font-bold text-slate-900">This school account is currently unavailable</h2>
            <p className="text-xs text-slate-500 mt-2">
              Please contact your school administration or platform support at {env.APP_SUPPORT_EMAIL}.
            </p>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  const sendAdminOtp = async () => {
    setError('');
    setOtpNotice('');
    setLoading(true);
    try {
      const res = await requestAdminOtp(loginId);
      setOtpSent(true);
      setOtp('');
      setSecondsLeft(res?.data?.resendCooldownSeconds || 60);
      setOtpNotice(res.message || '6-digit OTP sent to your Gmail. Valid for 1 minute.');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (isAdminOtpOnly) {
      if (!otpSent) {
        await sendAdminOtp();
        return;
      }
      setLoading(true);
      try {
        await verifyAdminOtp(loginId, otp);
        navigate('/');
      } catch (err) {
        setError(err.response?.data?.message || 'Invalid or expired OTP');
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const { mustChangePassword } = await login(config.role, loginId, password);
      if (mustChangePassword) {
        navigate('/change-password');
      } else {
        navigate('/');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid credentials or login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      <div className="flex-1 flex flex-col justify-center items-center px-4 py-12">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200 p-8">
          <div className="text-center mb-6">
            {schoolInfo?.logo ? (
              <img
                src={schoolInfo.logo}
                alt={schoolInfo?.name || 'School Logo'}
                className="w-16 h-16 mx-auto mb-3 rounded-xl object-contain border border-slate-200 bg-white p-1"
              />
            ) : (
              <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-primary-700 text-white font-extrabold text-xl flex items-center justify-center shadow-md">
                {(schoolInfo?.name || slug || 'SC')
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w) => w[0]?.toUpperCase() || '')
                  .join('') || 'SC'}
              </div>
            )}
            <span className="text-xs font-semibold px-2.5 py-1 bg-primary-50 text-primary-700 rounded-full">
              {schoolInfo?.name || (slug ? `${slug}.${env.ROOT_DOMAIN}` : env.APP_NAME)}
            </span>
            <h2 className="text-2xl font-bold text-slate-900 mt-2">{config.title}</h2>
            <p className="text-xs text-slate-500 mt-1">
              {isAdminOtpOnly
                ? 'Passwordless 6-Digit Gmail OTP Verification'
                : `Powered by ${env.APP_NAME} — ${env.APP_TAGLINE}`}
            </p>
          </div>

          {schoolInfo?.status === 'expired' && (
            <div className="mb-4 p-3 text-xs bg-amber-50 text-amber-800 border border-amber-200 rounded-lg">
              School subscription has expired. Only School Administrators may log in to renew.
            </div>
          )}

          {/* Role Navigation Pills */}
          <div className="flex flex-wrap gap-1.5 justify-center mb-6 p-1 bg-slate-100 rounded-xl">
            {Object.keys(ROLE_CONFIGS).map((k) => (
              <Link
                key={k}
                to={`/login/${k}`}
                onClick={() => { setError(''); setOtpSent(false); setOtp(''); setSecondsLeft(0); setOtpNotice(''); }}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg capitalize transition ${
                  roleKey === k ? 'bg-white text-slate-900 shadow-sm font-semibold' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {k}
              </Link>
            ))}
          </div>

          {error && (
            <div className="mb-4 p-3 text-xs bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">
              {error}
            </div>
          )}

          {otpNotice && isAdminOtpOnly && (
            <div className="mb-4 p-3 text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg">
              {otpNotice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {config.isMobile ? 'Mobile Number' : 'Email Address'}
              </label>
              <input
                type={config.isMobile ? 'tel' : 'email'}
                required
                disabled={isAdminOtpOnly && otpSent}
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                placeholder={config.placeholder}
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:bg-white transition disabled:opacity-60"
              />
            </div>

            {isAdminOtpOnly ? (
              otpSent && (
                <div className="space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <label className="font-medium text-slate-700">Enter 6-Digit Gmail OTP *</label>
                    <span className={secondsLeft > 0 ? 'text-amber-700 font-mono font-semibold' : 'text-rose-600 font-semibold'}>
                      {secondsLeft > 0 ? `Expires in ${secondsLeft}s` : 'OTP Expired'}
                    </span>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    className="w-full px-3.5 py-2.5 text-sm tracking-widest font-mono text-center bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500"
                  />
                  {secondsLeft === 0 ? (
                    <div className="flex justify-between items-center pt-1">
                      <button
                        type="button"
                        disabled={loading}
                        onClick={sendAdminOtp}
                        className="text-xs font-semibold text-primary-600 hover:underline"
                      >
                        Resend OTP
                      </button>
                      <button
                        type="button"
                        onClick={() => { setOtpSent(false); setOtp(''); setOtpNotice(''); setError(''); }}
                        className="text-xs text-slate-500 hover:underline"
                      >
                        Change Email
                      </button>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Resend button appears after {secondsLeft}s (max 5 resends per 15 min)
                    </p>
                  )}
                </div>
              )
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:bg-white transition"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading || (isAdminOtpOnly && otpSent && secondsLeft === 0)}
              className="w-full py-2.5 px-4 bg-primary-600 text-white font-medium text-sm rounded-lg hover:bg-primary-700 transition shadow-sm disabled:opacity-50"
            >
              {loading
                ? 'Please wait...'
                : isAdminOtpOnly
                  ? otpSent ? 'Verify 6-Digit OTP & Sign In' : 'Send 6-Digit Login OTP'
                  : 'Sign In'}
            </button>
          </form>
        </div>
      </div>

      <Footer />
    </div>
  );
}
