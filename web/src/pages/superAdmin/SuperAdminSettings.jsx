import React, { useState, useEffect } from 'react';
import { api } from '../../services/api.js';
import { useTheme } from '../../context/ThemeContext.jsx';
import { Card, Button } from '../../components/Card.jsx';

const EMAIL_CONTROLS = [
  {
    key: 'absentEmailEnabled',
    title: 'Absent Attendance Emails (All Schools)',
    desc: 'Default OFF to save SMTP cost. When OFF, daily absent alerts are blocked platform-wide across every school.',
  },
  {
    key: 'feeReceiptEmailEnabled',
    title: 'Fee Payment Receipt Emails',
    desc: 'Send automatic confirmation & receipt details when offline or online fee payments are captured.',
  },
  {
    key: 'feeReminderEmailEnabled',
    title: 'Pending Fee Reminder Emails',
    desc: 'Allow schools to send fee due reminders to parents.',
  },
  {
    key: 'subscriptionEmailEnabled',
    title: 'Subscription & Expiry Emails',
    desc: 'Send school onboarding welcome emails, 30/7/1-day expiry reminders, and renewal confirmations.',
  },
  {
    key: 'authEmailEnabled',
    title: 'Auth & Password Reset Emails',
    desc: 'Send one-time password reset and initial credential setup links.',
  },
];

export function SuperAdminSettings() {
  const { theme, setTheme } = useTheme();
  const [settings, setSettings] = useState({
    absentEmailEnabled: false,
    feeReceiptEmailEnabled: true,
    feeReminderEmailEnabled: true,
    subscriptionEmailEnabled: true,
    authEmailEnabled: true,
  });
  const [applyToAllSchools, setApplyToAllSchools] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    async function loadSettings() {
      try {
        const res = await api.get('/super-admin/settings');
        const data = res.data.data || {};
        setSettings({
          absentEmailEnabled: Boolean(data.absentEmailEnabled),
          feeReceiptEmailEnabled: data.feeReceiptEmailEnabled !== false,
          feeReminderEmailEnabled: data.feeReminderEmailEnabled !== false,
          subscriptionEmailEnabled: data.subscriptionEmailEnabled !== false,
          authEmailEnabled: data.authEmailEnabled !== false,
        });
      } catch (err) {
        setErrorMsg(err.response?.data?.message || 'Failed to load platform email settings');
      } finally {
        setLoading(false);
      }
    }
    loadSettings();
  }, []);

  const handleToggle = (key) => {
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');
    setErrorMsg('');
    try {
      const res = await api.put('/super-admin/settings', {
        ...settings,
        applyToAllSchools,
      });
      const synced = res.data.data?.syncedSchools ?? 0;
      setMessage(
        applyToAllSchools
          ? `Global email controls saved and applied across schools (${synced} school(s) updated).`
          : 'Global email controls saved (new schools will inherit these defaults).'
      );
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to save global settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading platform email controls...</div>;
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Global Email & Notification Controls</h2>
        <p className="text-xs text-slate-500">
          Master switches for all schools. Disabling an email type here stops it platform-wide and prevents unnecessary SMTP costs.
        </p>
      </div>

      <Card title="Appearance Theme" subtitle="Switch between Light and Dark mode across Super Admin Portal">
        <div className="flex gap-3">
          <Button size="sm" variant={theme === 'light' ? 'primary' : 'outline'} onClick={() => setTheme('light')}>
            ☀️ Light Mode
          </Button>
          <Button size="sm" variant={theme === 'dark' ? 'primary' : 'outline'} onClick={() => setTheme('dark')}>
            🌙 Dark Mode
          </Button>
        </div>
      </Card>

      {message && (
        <div className="p-3 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-medium">
          ✓ {message}
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-rose-50 text-rose-800 border border-rose-200 rounded-lg text-xs font-medium">
          ✕ {errorMsg}
        </div>
      )}

      <Card>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="divide-y divide-slate-100">
            {EMAIL_CONTROLS.map((item) => {
              const enabled = Boolean(settings[item.key]);
              return (
                <div key={item.key} className="py-3.5 flex items-start justify-between gap-4">
                  <div>
                    <div className="font-semibold text-sm text-slate-900">{item.title}</div>
                    <p className="text-xs text-slate-500 mt-0.5">{item.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggle(item.key)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold shrink-0 transition ${
                      enabled
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-slate-100 text-slate-600 border border-slate-300'
                    }`}
                  >
                    {enabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={applyToAllSchools}
                onChange={(e) => setApplyToAllSchools(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Apply these defaults to all existing schools too</span>
            </label>
            <Button size="md" loading={saving} type="submit">
              Save Global Email Controls
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
