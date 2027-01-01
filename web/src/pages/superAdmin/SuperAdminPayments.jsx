import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../services/api.js';
import { Card } from '../../components/Card.jsx';
import { Table } from '../../components/Modal.jsx';
import { env } from '../../config/env.js';

export function SuperAdminPayments() {
  const [payments, setPayments] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState('');

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const params = { limit: 100 };
      if (statusFilter) params.status = statusFilter;
      const res = await api.get('/super-admin/payments', { params });
      setPayments(Array.isArray(res.data.data) ? res.data.data : res.data.data?.payments || []);
    } catch (err) {
      console.error('Failed to load payments', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const downloadInvoice = async (payment) => {
    setDownloadingId(payment._id);
    try {
      const res = await api.get(`/super-admin/payments/${payment._id}/invoice`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      const invNo = `INV-${payment._id.toString().slice(-8).toUpperCase()}`;
      link.setAttribute('download', `${env.APP_NAME}-Receipt-${invNo}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      alert('Failed to download invoice PDF');
    } finally {
      setDownloadingId('');
    }
  };

  const paidPayments = payments.filter((p) => ['captured', 'manual'].includes(p.status));
  const totalRevenue = paidPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Subscription Payments &amp; Official Receipts</h2>
          <p className="text-xs text-slate-500">
            All school payments received by {env.APP_PARENT_COMPANY} ({env.APP_NAME}) with downloadable PDF receipts
          </p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs border rounded-lg bg-white text-slate-700 font-medium"
        >
          <option value="">All Payment Statuses</option>
          <option value="captured">Captured (Online)</option>
          <option value="manual">Manual / Recorded</option>
          <option value="pending">Pending</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-white border border-slate-200">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Collected Subscription Revenue</div>
          <div className="text-2xl font-extrabold text-emerald-700 mt-1">₹{totalRevenue.toLocaleString('en-IN')}</div>
        </div>
        <div className="p-4 rounded-xl bg-white border border-slate-200">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Paid Receipts Issued</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{paidPayments.length}</div>
        </div>
        <div className="p-4 rounded-xl bg-white border border-slate-200">
          <div className="text-[11px] font-semibold text-slate-500 uppercase">Total Displayed Records</div>
          <div className="text-2xl font-extrabold text-slate-700 mt-1">{payments.length}</div>
        </div>
      </div>

      <Card>
        {loading ? (
          <div className="p-6 text-center text-xs text-slate-500">Loading subscription payments...</div>
        ) : (
          <Table headers={['Date', 'Receipt No', 'School', 'Type', 'Amount (INR)', 'Reference / ID', 'Status', 'Receipt PDF']}>
            {payments.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-xs text-slate-400">
                  No subscription payments found.
                </td>
              </tr>
            ) : (
              payments.map((p) => {
                const invNo = `INV-${p._id.toString().slice(-8).toUpperCase()}`;
                return (
                  <tr key={p._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-xs text-slate-600">{new Date(p.createdAt).toLocaleDateString('en-IN')}</td>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-slate-900">{invNo}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 text-xs">{p.schoolId?.name || p.registrationData?.schoolName || 'School'}</div>
                      <div className="text-[11px] text-slate-400">{p.schoolId?.slug || p.registrationData?.slug}</div>
                    </td>
                    <td className="px-4 py-3 text-xs capitalize text-slate-600">{p.type}</td>
                    <td className="px-4 py-3 font-bold text-slate-900 text-xs">₹{Number(p.amount).toLocaleString('en-IN')}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{p.razorpayPaymentId || p.manualReference || p.razorpayOrderId || 'N/A'}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        ['captured', 'manual'].includes(p.status)
                          ? 'bg-emerald-100 text-emerald-800'
                          : p.status === 'failed'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-amber-100 text-amber-800'
                      }`}>
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {['captured', 'manual'].includes(p.status) && p.schoolId && (
                        <button
                          onClick={() => downloadInvoice(p)}
                          disabled={downloadingId === p._id}
                          className="text-primary-600 hover:underline font-semibold disabled:opacity-50"
                        >
                          {downloadingId === p._id ? 'Generating...' : 'Download PDF'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </Table>
        )}
      </Card>
    </div>
  );
}
