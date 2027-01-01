import React, { useState, useEffect } from 'react';
import { api } from '../../services/api.js';
import { useTheme } from '../../context/ThemeContext.jsx';
import { Card, Button } from '../../components/Card.jsx';
import { env } from '../../config/env.js';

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
    billingCompanyName: env.APP_PARENT_COMPANY,
    billingOwnerName: '',
    billingSupportEmail: env.APP_SUPPORT_EMAIL,
    billingPhone: '',
    billingAddress: '',
    billingGstin: '',
  });
  const [ownerGateway, setOwnerGateway] = useState(null);
  const [applyToAllSchools, setApplyToAllSchools] = useState(true);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    async function loadSettings() {
      try {
        const res = await api.get('/super-admin/settings');
        const data = res.data.data || {};
        const defaults = data.issuerDefaults || {};
        setSettings({
          absentEmailEnabled: Boolean(data.absentEmailEnabled),
          feeReceiptEmailEnabled: data.feeReceiptEmailEnabled !== false,
          feeReminderEmailEnabled: data.feeReminderEmailEnabled !== false,
          subscriptionEmailEnabled: data.subscriptionEmailEnabled !== false,
          authEmailEnabled: data.authEmailEnabled !== false,
          billingCompanyName: data.billingCompanyName || defaults.billingCompanyName || env.APP_PARENT_COMPANY,
          billingOwnerName: data.billingOwnerName || defaults.billingOwnerName || '',
          billingSupportEmail: data.billingSupportEmail || defaults.billingSupportEmail || env.APP_SUPPORT_EMAIL,
          billingPhone: data.billingPhone || defaults.billingPhone || '',
          billingAddress: data.billingAddress || defaults.billingAddress || '',
          billingGstin: data.billingGstin || defaults.billingGstin || '',
        });
        setOwnerGateway(data.ownerGateway || null);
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

  const handleCopyWebhook = async () => {
    if (!ownerGateway?.webhookUrl) return;
    try {
      await navigator.clipboard?.writeText(ownerGateway.webhookUrl);
      setCopiedWebhook(true);
      setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {
      alert('Copy failed — please copy manually.');
    }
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
          ? `Global settings & company receipt profile saved (${synced} school(s) synced).`
          : 'Global settings & company receipt profile saved.'
      );
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to save global settings');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading platform controls...</div>;
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Platform Controls, Owner Gateway &amp; Receipt Profile</h2>
        <p className="text-xs text-slate-500">
          Manage company/owner invoice branding, Razorpay owner gateway status, and platform-wide email switches.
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

      {ownerGateway && (
        <Card
          title="Owner Razorpay Subscription Gateway (SaaS Revenue)"
          subtitle="School signups and renewals deposit directly into this owner Razorpay account — never school fee accounts"
        >
          <div className="space-y-3 text-xs">
            <div className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
              ownerGateway.mode === 'live'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}>
              <div>
                <div className="font-bold uppercase tracking-wide">
                  {ownerGateway.configured
                    ? `GATEWAY CONNECTED (${ownerGateway.mode.toUpperCase()} MODE)`
                    : 'GATEWAY NOT CONFIGURED'}
                </div>
                <div className="mt-0.5 text-[11px]">
                  Active Owner Key ID: <span className="font-mono font-bold">{ownerGateway.maskedKeyId || 'Not set'}</span>
                </div>
              </div>
              <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                ownerGateway.hasWebhookSecret ? 'bg-white/80 text-slate-800 border border-slate-300' : 'bg-rose-100 text-rose-800'
              }`}>
                Webhook Secret: {ownerGateway.hasWebhookSecret ? 'Configured' : 'Missing'}
              </span>
            </div>

            {ownerGateway.webhookUrl && (
              <div>
                <div className="font-semibold text-slate-700 mb-1">Owner Razorpay Webhook URL (Paste in Razorpay Dashboard → Settings → Webhooks):</div>
                <div className="p-3 bg-slate-900 text-emerald-400 font-mono text-xs rounded-lg break-all flex justify-between items-center gap-2">
                  <span>{ownerGateway.webhookUrl}</span>
                  <button
                    type="button"
                    onClick={handleCopyWebhook}
                    className={`px-2.5 py-1 rounded text-[11px] font-semibold shrink-0 transition ${
                      copiedWebhook ? 'bg-emerald-600 text-white' : 'bg-slate-700 hover:bg-slate-600 text-white'
                    }`}
                  >
                    {copiedWebhook ? '✓ Copied!' : 'Copy URL'}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5">
                  Enable events: <span className="font-mono font-semibold text-slate-700">{(ownerGateway.requiredEvents || []).join(', ')}</span>.
                  To switch from Test to Live mode, update <span className="font-mono">OWNER_RAZORPAY_KEY_ID</span>, <span className="font-mono">OWNER_RAZORPAY_KEY_SECRET</span>, and <span className="font-mono">OWNER_RAZORPAY_WEBHOOK_SECRET</span> in Render Environment Variables.
                </p>
              </div>
            )}
          </div>
        </Card>
      )}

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

      <form onSubmit={handleSave} className="space-y-6">
        <Card
          title="Company & Owner Invoice Details"
          subtitle="Printed under 'Issued By' on every School Admin & Super Admin subscription PDF receipt"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Company / Organization Name</label>
              <input
                type="text"
                value={settings.billingCompanyName}
                onChange={(e) => setSettings((p) => ({ ...p, billingCompanyName: e.target.value }))}
                placeholder="Fluxian"
                className="w-full px-3 py-2 border rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Owner / Authorized Signatory Name</label>
              <input
                type="text"
                value={settings.billingOwnerName}
                onChange={(e) => setSettings((p) => ({ ...p, billingOwnerName: e.target.value }))}
                placeholder="e.g. Arun Kumar Pal"
                className="w-full px-3 py-2 border rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Official Billing Email</label>
              <input
                type="email"
                value={settings.billingSupportEmail}
                onChange={(e) => setSettings((p) => ({ ...p, billingSupportEmail: e.target.value }))}
                placeholder="admin@shikshio.in"
                className="w-full px-3 py-2 border rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Business Phone (Optional)</label>
              <input
                type="text"
                value={settings.billingPhone}
                onChange={(e) => setSettings((p) => ({ ...p, billingPhone: e.target.value }))}
                placeholder="+91 98xxxxxxxx"
                className="w-full px-3 py-2 border rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">GSTIN (Optional — leave blank if unregistered)</label>
              <input
                type="text"
                value={settings.billingGstin}
                onChange={(e) => setSettings((p) => ({ ...p, billingGstin: e.target.value }))}
                placeholder="22AAAAA0000A1Z5"
                className="w-full px-3 py-2 border rounded-lg text-sm uppercase"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Registered Office Address (Optional)</label>
              <input
                type="text"
                value={settings.billingAddress}
                onChange={(e) => setSettings((p) => ({ ...p, billingAddress: e.target.value }))}
                placeholder="City, State, India"
                className="w-full px-3 py-2 border rounded-lg text-sm"
              />
            </div>
          </div>
        </Card>

        <Card title="Global Email & Notification Controls" subtitle="Master switches across all schools">
          <div className="space-y-4">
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
                <span>Apply email defaults to all existing schools too</span>
              </label>
              <Button size="md" loading={saving} type="submit">
                Save Settings &amp; Receipt Profile
              </Button>
            </div>
          </div>
        </Card>
      </form>
    </div>
  );
}
