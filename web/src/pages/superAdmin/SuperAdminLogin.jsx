import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { env } from '../../config/env.js';
import { consumeSessionWarning } from '../../utils/authStorage.js';
import { Footer } from '../../components/Footer.jsx';

export function SuperAdminLogin() {
  const { requestSuperAdminOtp, verifySuperAdminOtp } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState(() => consumeSessionWarning());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!otpSent || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpSent, secondsLeft]);

  const sendOtp = async () => {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const res = await requestSuperAdminOtp(email);
      setOtpSent(true);
      setOtp('');
      setSecondsLeft(res?.data?.resendCooldownSeconds || 60);
      setNotice(res.message || '6-digit OTP sent. Valid for 1 minute.');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!otpSent) {
      await sendOtp();
      return;
    }

    setError('');
    setLoading(true);
    try {
      await verifySuperAdminOtp(email, otp);
      navigate(`/${env.SUPER_ADMIN_PORTAL_PATH}`);
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired OTP');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-between">
      <div className="flex-1 flex flex-col justify-center items-center px-4 py-12">
        <div className="w-full max-w-md bg-slate-800 rounded-2xl shadow-2xl border border-slate-700 p-8 text-white">
          <div className="text-center mb-6">
            <img src={env.APP_LOGO} alt={env.APP_NAME} className="w-14 h-14 mx-auto mb-3 rounded-xl object-contain bg-white p-1" />
            <span className="text-xs font-semibold px-2.5 py-1 bg-primary-900/50 text-primary-300 border border-primary-700 rounded-full">
              {env.APP_NAME} — SaaS Owner Control Panel
            </span>
            <h2 className="text-2xl font-bold mt-3">Super Admin Sign In</h2>
            <p className="text-xs text-slate-400 mt-1">Passwordless 6-Digit Gmail OTP Verification</p>
          </div>

          {error && (
            <div className="mb-4 p-3 text-xs bg-rose-950 text-rose-300 border border-rose-800 rounded-lg">
              {error}
            </div>
          )}

          {notice && (
            <div className="mb-4 p-3 text-xs bg-emerald-950 text-emerald-300 border border-emerald-800 rounded-lg">
              {notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Super Admin Email</label>
              <input
                type="email"
                required
                disabled={otpSent}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@example.com"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-900 border border-slate-700 rounded-lg focus:ring-2 focus:ring-primary-500 text-white transition disabled:opacity-60"
              />
            </div>

            {otpSent && (
              <div className="space-y-2">
                <div className="flex justify-between items-center text-xs">
                  <label className="font-medium text-slate-300">6-Digit Gmail OTP *</label>
                  <span className={secondsLeft > 0 ? 'text-amber-300 font-mono' : 'text-rose-400 font-semibold'}>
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
                  className="w-full px-3.5 py-2.5 text-sm tracking-widest font-mono text-center bg-slate-900 border border-slate-700 rounded-lg focus:ring-2 focus:ring-primary-500 text-white transition"
                />
                {secondsLeft === 0 ? (
                  <div className="flex justify-between items-center pt-1">
                    <button
                      type="button"
                      disabled={loading}
                      onClick={sendOtp}
                      className="text-xs font-semibold text-primary-400 hover:underline"
                    >
                      Resend OTP
                    </button>
                    <button
                      type="button"
                      onClick={() => { setOtpSent(false); setOtp(''); setNotice(''); setError(''); }}
                      className="text-xs text-slate-400 hover:underline"
                    >
                      Change Email
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    Resend button unlocks after {secondsLeft}s (max 5 resends / 15 min)
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || (otpSent && secondsLeft === 0)}
              className="w-full py-2.5 px-4 bg-primary-600 text-white font-semibold text-sm rounded-lg hover:bg-primary-500 focus:ring-4 focus:ring-primary-800 transition shadow-lg disabled:opacity-50"
            >
              {loading
                ? 'Please wait...'
                : otpSent ? 'Verify 6-Digit OTP & Sign In' : 'Send 6-Digit Security OTP'}
            </button>
          </form>
        </div>
      </div>

      <Footer />
    </div>
  );
}
