import React, { useState, useEffect } from 'react';
import { api } from '../../services/api.js';
import { Card } from '../../components/Card.jsx';
import { Table } from '../../components/Modal.jsx';

export function SuperAdminPayments() {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadPayments() {
      try {
        const res = await api.get('/super-admin/payments');
        setPayments(Array.isArray(res.data.data) ? res.data.data : res.data.data?.payments || []);
      } catch (err) {
        console.error('Failed to load payments', err);
      } finally {
        setLoading(false);
      }
    }
    loadPayments();
  }, []);

  const downloadInvoice = async (paymentId) => {
    try {
      const res = await api.get(`/super-admin/payments/${paymentId}/invoice`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `invoice-${paymentId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      alert('Failed to download invoice PDF');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Subscription Payments & Invoices</h2>
          <p className="text-xs text-slate-500">Owner revenue ledger with printable PDF invoices</p>
        </div>
      </div>

      <Card>
        <Table headers={['Date', 'School', 'Type', 'Amount (INR)', 'Reference / ID', 'Status', 'Invoice']}>
          {payments.map((p) => (
            <tr key={p._id} className="hover:bg-slate-50">
              <td className="px-4 py-3 text-xs text-slate-600">{new Date(p.createdAt).toLocaleDateString()}</td>
              <td className="px-4 py-3">
                <div className="font-semibold text-slate-900">{p.schoolId?.name || p.registrationData?.schoolName || 'School'}</div>
                <div className="text-xs text-slate-400">{p.schoolId?.slug || p.registrationData?.slug}</div>
              </td>
              <td className="px-4 py-3 text-xs capitalize text-slate-600">{p.type}</td>
              <td className="px-4 py-3 font-bold text-slate-900">₹{p.amount}</td>
              <td className="px-4 py-3 font-mono text-xs text-slate-500">{p.razorpayPaymentId || p.manualReference || p.razorpayOrderId || 'N/A'}</td>
              <td className="px-4 py-3">
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                  ['captured', 'manual'].includes(p.status) ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                }`}>
                  {p.status}
                </span>
              </td>
              <td className="px-4 py-3 text-xs">
                {['captured', 'manual'].includes(p.status) && p.schoolId && (
                  <button
                    onClick={() => downloadInvoice(p._id)}
                    className="text-primary-600 hover:underline font-semibold"
                  >
                    Download PDF
                  </button>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
