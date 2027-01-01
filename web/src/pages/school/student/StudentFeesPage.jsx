import React, { useState, useEffect } from 'react';
import { api } from '../../../services/api.js';
import { downloadReceiptPdf, viewReceiptPdf } from '../../../utils/downloadReceipt.js';
import { ensureRazorpayLoaded } from '../../../utils/razorpayCheckout.js';
import { Card, Button } from '../../../components/Card.jsx';
import { env } from '../../../config/env.js';

export function StudentFeesPage() {
  const [children, setChildren] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [student, setStudent] = useState(null);
  const [fees, setFees] = useState(null);
  const [ledger, setLedger] = useState(null);
  const [loading, setLoading] = useState(true);
  const [payAmount, setPayAmount] = useState('');
  const [paying, setPaying] = useState(false);
  const [payMsg, setPayMsg] = useState('');
  const [payErr, setPayErr] = useState('');

  const loadData = async (targetId = selectedId) => {
    try {
      const dashUrl = targetId ? `/dashboard?studentId=${targetId}` : '/dashboard';
      const ledgerUrl = targetId ? `/fees/my-ledger?studentId=${targetId}` : '/fees/my-ledger';
      const [dashRes, ledgerRes] = await Promise.all([
        api.get(dashUrl),
        api.get(ledgerUrl).catch(() => ({ data: { data: null } })),
      ]);
      const d = dashRes.data.data;
      if (d?.children) {
        setChildren(d.children);
        const active = d.activeChild;
        if (!targetId && d.children[0]) setSelectedId(d.children[0].id);
        setStudent(active?.student || null);
        setFees(active?.fees || null);
        const p = active?.fees?.pendingAmount ?? active?.fees?.balance ?? 0;
        setPayAmount(p > 0 ? String(p) : '500');
      } else {
        setStudent(d?.student || null);
        setFees(d?.fees || null);
        const p = d?.fees?.pendingAmount ?? d?.fees?.balance ?? 0;
        setPayAmount(p > 0 ? String(p) : '500');
      }
      setLedger(ledgerRes.data.data);
    } catch (err) {
      console.error('Failed to load fees', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(selectedId);
  }, [selectedId]);

  const handlePayOnline = async () => {
    setPayMsg('');
    setPayErr('');
    const sid = student?.id;
    const amt = Number(payAmount);
    if (!sid || !amt || amt <= 0) {
      setPayErr('Please enter a valid fee amount greater than 0.');
      return;
    }

    setPaying(true);
    try {
      const res = await api.post('/fees/pay/online/order', { studentId: sid, amount: amt });
      const { orderId, amount, currency, keyId } = res.data.data;
      const RazorpayCtor = await ensureRazorpayLoaded();

      const rzp = new RazorpayCtor({
        key: keyId,
        amount: Math.round(amount * 100),
        currency,
        name: env.APP_NAME,
        description: `Fee Payment for ${student?.name || 'Student'}`,
        order_id: orderId,
        handler: async (resp) => {
          try {
            await api.post('/fees/pay/online/verify', {
              razorpayOrderId: resp.razorpay_order_id,
              razorpayPaymentId: resp.razorpay_payment_id,
              razorpaySignature: resp.razorpay_signature,
            });
            setPayMsg('Payment verified and fee receipt generated!');
            loadData(sid);
          } catch (vErr) {
            setPayErr(vErr.response?.data?.message || 'Payment verification failed');
          }
        },
        modal: { ondismiss: () => setPaying(false) },
        theme: { color: '#1e3a8a' },
      });
      rzp.on('payment.failed', (resp) => setPayErr(resp?.error?.description || 'Payment failed'));
      rzp.open();
    } catch (err) {
      setPayErr(err.response?.data?.message || err.message || 'Online payment failed');
    } finally {
      setPaying(false);
    }
  };

  if (loading) return <div className="p-8 text-center text-slate-500">Loading fees & receipts...</div>;

  const payments = ledger?.payments || [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Fees &amp; Receipts</h2>
        <p className="text-xs text-slate-500">Pay school fees online via Razorpay and download official PDF receipts</p>
      </div>

      {children.length > 1 && (
        <div className="bg-white p-3 rounded-xl border border-slate-200 flex flex-wrap gap-2 items-center">
          <span className="text-xs font-semibold text-slate-500">Child:</span>
          {children.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedId(c.id)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                selectedId === c.id ? 'bg-primary-600 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {c.name} ({c.class})
            </button>
          ))}
        </div>
      )}

      <Card className="border-l-4 border-l-emerald-600">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <div className="text-xs font-semibold text-slate-500 uppercase">Pending Fee Balance</div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">
              ₹{fees?.pendingAmount ?? fees?.balance ?? 0}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Total Due: ₹{fees?.totalAmount ?? fees?.totalDue ?? 0} • Paid: ₹{fees?.paidAmount ?? fees?.totalPaid ?? 0}
            </div>
          </div>

          {ledger?.onlinePaymentEnabled ? (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                min="1"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-32 px-3 py-2 text-sm border rounded-lg"
                placeholder="Amount"
              />
              <Button size="md" loading={paying} onClick={handlePayOnline}>
                💳 Pay Online (Razorpay)
              </Button>
            </div>
          ) : (
            <div className="px-3.5 py-2 rounded-lg bg-slate-100 border border-slate-200 text-xs font-medium text-slate-600">
              Online fee payment is currently unavailable. Please pay at the school office.
            </div>
          )}
        </div>
        {payMsg && <div className="mt-3 p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs">✓ {payMsg}</div>}
        {payErr && <div className="mt-3 p-2.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs">✕ {payErr}</div>}
      </Card>

      <Card title="Payment History & PDF Receipts" subtitle="All verified transactions">
        {payments.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">No fee payments recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {payments.map((p) => (
              <div key={p._id} className="py-3 flex flex-wrap justify-between items-center gap-2 text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{p.receiptNo}</div>
                  <div className="text-[11px] text-slate-400">
                    {new Date(p.createdAt).toLocaleDateString()} • ₹{p.amount} ({p.mode})
                  </div>
                </div>
                {p.receiptId && (
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => viewReceiptPdf(p.receiptId).catch(() => alert('Failed to open receipt'))}
                      className="text-slate-700 hover:underline font-semibold"
                    >
                      👁️ View
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadReceiptPdf(p.receiptId, p.receiptNo).catch(() => alert('Failed to download receipt'))}
                      className="text-primary-600 hover:underline font-semibold"
                    >
                      📄 Download PDF
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
