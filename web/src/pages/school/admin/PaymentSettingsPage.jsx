import React, { useState, useEffect } from 'react';
import { api } from '../../../services/api.js';
import { Card, Button } from '../../../components/Card.jsx';

export function PaymentSettingsPage() {
  const [keyId, setKeyId] = useState('');
  const [keySecret, setKeySecret] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [mode, setMode] = useState('test');

  const [configured, setConfigured] = useState(false);
  const [maskedKeyId, setMaskedKeyId] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [requiredEvents, setRequiredEvents] = useState(['payment.captured', 'payment.failed', 'order.paid']);
  const [lastTestedAt, setLastTestedAt] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState('');
  const [testResult, setTestResult] = useState(null);

  const loadSettings = async () => {
    try {
      const res = await api.get('/settings/razorpay');
      const data = res.data.data;
      setWebhookUrl(data.webhookUrl || '');
      if (data.requiredEvents) setRequiredEvents(data.requiredEvents);
      if (data.isConfigured) {
        setConfigured(true);
        setMaskedKeyId(data.maskedKeyId || '****');
        setMode(data.mode || 'test');
        setLastTestedAt(data.lastTestedAt);
      }
    } catch (err) {
      console.error('Failed to load Razorpay settings', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setMessage('');
    const cleanKeyId = keyId.trim();
    if (!/^rzp_(test|live)_[A-Za-z0-9_]+$/.test(cleanKeyId)) {
      alert('Invalid Razorpay Key ID. It must start with rzp_test_ or rzp_live_ (do not enter your email).');
      return;
    }
    setSaving(true);

    try {
      const res = await api.post('/settings/razorpay', {
        keyId: cleanKeyId,
        keySecret: keySecret.trim(),
        webhookSecret: webhookSecret.trim(),
        mode,
      });

      const saved = res.data.data;
      setMessage('Razorpay credentials encrypted (AES-256-GCM) and saved successfully!');
      setConfigured(true);
      setMaskedKeyId(saved.maskedKeyId || '****');
      setWebhookUrl(saved.webhookUrl || webhookUrl);
      setKeySecret('');
      setWebhookSecret('');
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);

    try {
      const res = await api.post('/settings/razorpay/test');
      setTestResult({ success: true, message: res.data.message || 'Connection successful!' });
      loadSettings();
    } catch (err) {
      setTestResult({ success: false, message: err.response?.data?.message || 'Connection failed. Please verify API keys.' });
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading payment gateway configuration...</div>;
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">School Razorpay Gateway Setup</h2>
        <p className="text-xs text-slate-500">
          Student fee payments deposit directly into your school's own Razorpay account.
        </p>
      </div>

      {/* Webhook Instructions Panel */}
      <Card title="Step-by-Step Setup Instructions" subtitle="Configure your keys & webhook in Razorpay Dashboard">
        <ol className="list-decimal list-inside text-xs text-slate-600 space-y-2">
          <li>Go to Razorpay Dashboard → <strong>Settings → API Keys</strong> to generate your Key ID and Key Secret.</li>
          <li>Go to <strong>Settings → Webhooks → Add New Webhook</strong> and paste your school's exact Webhook URL:</li>
        </ol>
        {webhookUrl && (
          <div className="mt-3 p-3 bg-slate-900 text-emerald-400 font-mono text-xs rounded-lg break-all flex justify-between items-center gap-2">
            <span>{webhookUrl}</span>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(webhookUrl)}
              className="px-2 py-1 bg-slate-700 text-white rounded text-[11px] shrink-0"
            >
              Copy URL
            </button>
          </div>
        )}
        <p className="text-xs text-slate-500 mt-2">
          Enable webhook events: <span className="font-mono font-semibold text-slate-700">{requiredEvents.join(', ')}</span>
        </p>
        <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2.5 mt-2">
          <strong>Localhost testing note:</strong> Razorpay Dashboard rejects <code>.localhost</code> URLs. In local dev, expose port 5000 using <code>ngrok http 5000</code> and replace the domain part with your public <code>https://&lt;id&gt;.ngrok-free.app</code> URL. In production with a real domain, the URL above works directly.
        </p>
      </Card>

      {/* Razorpay Transaction Fee / Deduction Breakdown */}
      <Card title="Razorpay Transaction Charges Breakdown" subtitle="How much Razorpay deducts on each online fee payment">
        <div className="space-y-3 text-xs text-slate-600">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">Standard Domestic Fee</div>
              <div className="text-lg font-extrabold text-slate-900 mt-0.5">2.00% + 18% GST</div>
              <div className="text-[11px] font-semibold text-primary-700 mt-0.5">Total: 2.36% per txn</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">Example (₹10,000 Fee)</div>
              <div className="text-lg font-extrabold text-emerald-700 mt-0.5">₹9,764 Settled</div>
              <div className="text-[11px] text-slate-500 mt-0.5">~₹236 deducted by Razorpay</div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">Bank Settlement</div>
              <div className="text-lg font-extrabold text-slate-900 mt-0.5">T+2 Days</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Direct to school bank A/C</div>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            <strong>Note:</strong> Standard Razorpay pricing is <strong>2% platform fee + 18% GST on the fee (2.36% effective deduction)</strong> for UPI, Debit/Credit Cards, Netbanking &amp; Wallets. International cards / Amex carry ~3.00% + GST, and RuPay/zero-MDR rules follow your school&apos;s own Razorpay merchant agreement.
          </p>
        </div>
      </Card>

      <Card>
        {configured && (
          <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-emerald-800 uppercase tracking-wide">
                Status: Configured ({mode.toUpperCase()} MODE)
              </div>
              <div className="text-xs text-emerald-700 mt-1">
                Active Key ID: <span className="font-mono font-bold">{maskedKeyId}</span>
              </div>
              {lastTestedAt && (
                <div className="text-[11px] text-emerald-600 mt-0.5">
                  Last tested: {new Date(lastTestedAt).toLocaleString()}
                </div>
              )}
            </div>
            <Button size="sm" variant="outline" loading={testing} onClick={handleTestConnection}>
              Test Connection
            </Button>
          </div>
        )}

        {mode === 'test' && configured && (
          <div className="mb-4 p-3 bg-amber-50 text-amber-800 border border-amber-200 rounded-lg text-xs">
            ⚠️ Test Mode keys are active. Switch to Live Mode keys before collecting real fees from parents.
          </div>
        )}

        {testResult && (
          <div className={`mb-6 p-3 rounded-lg text-xs ${
            testResult.success ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}>
            {testResult.message}
          </div>
        )}

        {message && (
          <div className="mb-6 p-3 bg-blue-50 text-blue-800 border border-blue-200 rounded-lg text-xs">
            {message}
          </div>
        )}

        <form onSubmit={handleSave} autoComplete="off" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Razorpay Key ID *</label>
              <input
                type="text"
                name="rzp_api_key_id"
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                required
                value={keyId}
                onChange={(e) => setKeyId(e.target.value)}
                placeholder="rzp_test_xxxxxxxxxxxx"
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mode *</label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              >
                <option value="test">Test Mode</option>
                <option value="live">Live Mode</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Razorpay Key Secret *</label>
            <input
              type="password"
              name="rzp_api_key_secret"
              autoComplete="new-password"
              data-lpignore="true"
              data-1p-ignore="true"
              required
              value={keySecret}
              onChange={(e) => setKeySecret(e.target.value)}
              placeholder="Paste Key Secret from Razorpay"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Razorpay Webhook Secret *</label>
            <input
              type="password"
              name="rzp_webhook_secret"
              autoComplete="new-password"
              data-lpignore="true"
              data-1p-ignore="true"
              required
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
              placeholder="Paste Webhook Secret from Razorpay"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Encrypted at rest with AES-256-GCM. Secrets are never returned to the browser.
            </p>
          </div>

          <div className="pt-2">
            <Button size="md" loading={saving} type="submit">
              Save Encrypted Credentials
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
