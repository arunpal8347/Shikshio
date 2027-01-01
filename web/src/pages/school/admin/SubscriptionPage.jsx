import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../../services/api.js';
import { useAuth } from '../../../context/AuthContext.jsx';
import { useSubdomain } from '../../../context/SubdomainContext.jsx';
import { Card, Button } from '../../../components/Card.jsx';
import { Table } from '../../../components/Modal.jsx';
import { env } from '../../../config/env.js';

export function SubscriptionPage() {
  const { user } = useAuth();
  const { school } = useSubdomain();
  const [subscription, setSubscription] = useState(null);
  const [payments, setPayments] = useState([]);
  const [totalPaid, setTotalPaid] = useState(0);
  const [issuer, setIssuer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [renewing, setRenewing] = useState(false);
  const [downloadingId, setDownloadingId] = useState('');
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [curRes, payRes] = await Promise.all([
        api.get('/subscription/current'),
        api.get('/subscription/payments'),
      ]);
      setSubscription(curRes.data.data || null);
      setPayments(payRes.data.data?.payments || []);
      setTotalPaid(payRes.data.data?.totalPaid || 0);
      setIssuer(payRes.data.data?.issuer || null);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to load subscription details');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDownloadReceipt = async (payment) => {
    setDownloadingId(payment._id);
    try {
      const res = await api.get(`/subscription/invoice/${payment._id}`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${env.APP_NAME}-Receipt-${payment.invoiceNumber || payment._id}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      alert('Failed to download subscription receipt PDF');
    } finally {
      setDownloadingId('');
    }
  };

  const handleRenewSubscription = async () => {
    if (!window.Razorpay) {
      alert('Razorpay Checkout SDK is still loading. Please try again in a moment.');
      return;
    }
    setRenewing(true);
    setMessage('');
    setErrorMsg('');
    try {
      const orderRes = await api.post('/subscription/renew/order');
      const { orderId, amount, currency, keyId } = orderRes.data.data;

      const options = {
        key: keyId,
        amount: Math.round(amount * 100),
        currency: currency || 'INR',
        name: `${issuer?.parentCompany || env.APP_PARENT_COMPANY} (${env.APP_NAME})`,
        description: `Annual ERP Subscription Renewal — ${school?.name || ''}`,
        order_id: orderId,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
        },
        theme: { color: '#2563eb' },
        handler: async (response) => {
          try {
            await api.post('/subscription/renew/verify', {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            setMessage('Subscription renewed successfully! Your new receipt is ready below.');
            await loadData();
          } catch (verifyErr) {
            setErrorMsg(verifyErr.response?.data?.message || 'Payment verification failed');
          } finally {
            setRenewing(false);
          }
        },
        modal: {
          ondismiss: () => setRenewing(false),
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (resp) => {
        setErrorMsg(resp.error?.description || 'Payment failed');
        setRenewing(false);
      });
      rzp.open();
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Could not initiate renewal payment');
      setRenewing(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading ERP subscription &amp; receipts...</div>;
  }

  const endsAt = subscription?.endsAt ? new Date(subscription.endsAt) : null;
  const daysLeft = endsAt ? Math.ceil((endsAt - Date.now()) / (1000 * 60 * 60 * 24)) : null;

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">ERP Subscription &amp; Official Receipts</h2>
          <p className="text-xs text-slate-500">
            Manage your {env.APP_NAME} plan and download official receipts issued by {issuer?.parentCompany || env.APP_PARENT_COMPANY}
          </p>
        </div>
        <Button size="sm" loading={renewing} onClick={handleRenewSubscription}>
          Renew Subscription (₹{Number(subscription?.renewalPrice || 9999).toLocaleString('en-IN')})
        </Button>
      </div>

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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <Card title="Current Subscription Status" subtitle={subscription?.plan?.name || 'Annual Plan'}>
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Plan Status</span>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                subscription?.isExpired ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-800'
              }`}>
                {subscription?.isExpired ? 'EXPIRED' : (subscription?.status || 'ACTIVE')}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Valid From</span>
              <span className="font-semibold text-slate-800">
                {subscription?.startsAt ? new Date(subscription.startsAt).toLocaleDateString('en-IN') : 'N/A'}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-500">Valid Until</span>
              <span className="font-semibold text-slate-800">
                {endsAt ? endsAt.toLocaleDateString('en-IN') : 'N/A'}
                {daysLeft != null && (
                  <span className={`ml-2 text-[11px] ${daysLeft <= 15 ? 'text-amber-600 font-bold' : 'text-slate-400'}`}>
                    ({daysLeft > 0 ? `${daysLeft} days left` : 'Expired'})
                  </span>
                )}
              </span>
            </div>
            <div className="flex items-center justify-between py-1.5">
              <span className="text-slate-500">Total Paid to {env.APP_NAME}</span>
              <span className="text-base font-extrabold text-primary-700">
                ₹{Number(totalPaid).toLocaleString('en-IN')}
              </span>
            </div>
          </div>
        </Card>

        <Card title="Billed By (SaaS Company & Owner)" subtitle="Official issuer printed on your receipts">
          <div className="space-y-2 text-xs text-slate-600">
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Company / Product</span>
              <span className="font-bold text-slate-900">
                {issuer?.parentCompany || env.APP_PARENT_COMPANY} ({issuer?.appName || env.APP_NAME})
              </span>
            </div>
            {issuer?.ownerName && (
              <div className="flex items-center justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Authorized Owner</span>
                <span className="font-semibold text-slate-800">{issuer.ownerName}</span>
              </div>
            )}
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <span className="text-slate-500">Billing Email</span>
              <span className="font-semibold text-slate-800">{issuer?.supportEmail || env.APP_SUPPORT_EMAIL}</span>
            </div>
            {issuer?.companyPhone && (
              <div className="flex items-center justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Phone</span>
                <span className="font-semibold text-slate-800">{issuer.companyPhone}</span>
              </div>
            )}
            {issuer?.companyAddress && (
              <div className="flex items-center justify-between py-1 border-b border-slate-100 gap-4">
                <span className="text-slate-500 shrink-0">Address</span>
                <span className="font-medium text-slate-800 text-right">{issuer.companyAddress}</span>
              </div>
            )}
            {issuer?.companyGstin && (
              <div className="flex items-center justify-between py-1">
                <span className="text-slate-500">GSTIN</span>
                <span className="font-mono font-semibold text-slate-800">{issuer.companyGstin}</span>
              </div>
            )}
            <div className="flex items-center justify-between py-1">
              <span className="text-slate-500">Website</span>
              <span className="font-medium text-primary-600">{issuer?.parentUrl || env.APP_PARENT_URL}</span>
            </div>
          </div>
        </Card>
      </div>

      <Card
        title="Subscription Payment Receipts"
        subtitle="All subscription & renewal invoices paid by your school"
      >
        <Table headers={['Date', 'Receipt No', 'Plan & Type', 'Transaction Ref', 'Amount', 'Status', 'Receipt PDF']}>
          {payments.length === 0 ? (
            <tr>
              <td colSpan={7} className="px-4 py-8 text-center text-xs text-slate-400">
                No subscription receipts recorded yet.
              </td>
            </tr>
          ) : (
            payments.map((p) => (
              <tr key={p._id} className="hover:bg-slate-50">
                <td className="px-4 py-3 text-xs text-slate-600">
                  {new Date(p.date).toLocaleDateString('en-IN')}
                </td>
                <td className="px-4 py-3 font-mono text-xs font-bold text-slate-900">
                  {p.invoiceNumber}
                </td>
                <td className="px-4 py-3 text-xs text-slate-700">
                  <div className="font-semibold">{p.planName}</div>
                  <div className="text-[11px] text-slate-400 capitalize">{p.type} • {p.durationDays} days</div>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-500">
                  {p.paymentRef || p.razorpayOrderId || 'N/A'}
                </td>
                <td className="px-4 py-3 font-bold text-slate-900 text-xs">
                  ₹{Number(p.amount).toLocaleString('en-IN')}
                </td>
                <td className="px-4 py-3">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
                    {p.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs">
                  <Button
                    size="sm"
                    variant="outline"
                    loading={downloadingId === p._id}
                    onClick={() => handleDownloadReceipt(p)}
                  >
                    Download Receipt
                  </Button>
                </td>
              </tr>
            ))
          )}
        </Table>
      </Card>
    </div>
  );
}
