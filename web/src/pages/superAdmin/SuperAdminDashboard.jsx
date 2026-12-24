import React, { useState, useEffect } from 'react';
import { api } from '../../services/api.js';
import { Card } from '../../components/Card.jsx';

export function SuperAdminDashboard() {
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadMetrics() {
      try {
        const res = await api.get('/super-admin/dashboard');
        setMetrics(res.data.data);
      } catch (err) {
        console.error('Failed to load super admin metrics', err);
      } finally {
        setLoading(false);
      }
    }
    loadMetrics();
  }, []);

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading SaaS metrics...</div>;
  }

  const { schools, revenue, recentPayments = [] } = metrics || {};

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">SaaS Overview</h2>
          <p className="text-xs text-slate-500">High-level platform health, MRR, and school tenancies</p>
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="border-l-4 border-l-primary-600">
          <div className="text-xs font-semibold text-slate-500 uppercase">Total Schools</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{schools?.total || 0}</div>
          <div className="text-xs text-emerald-600 font-medium mt-1">Active: {schools?.active || 0}</div>
        </Card>

        <Card className="border-l-4 border-l-amber-500">
          <div className="text-xs font-semibold text-slate-500 uppercase">Paused / Expired</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {(schools?.paused || 0) + (schools?.expired || 0)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Paused: {schools?.paused || 0} • Expired: {schools?.expired || 0}
          </div>
        </Card>

        <Card className="border-l-4 border-l-emerald-600">
          <div className="text-xs font-semibold text-slate-500 uppercase">Total Revenue</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">₹{revenue?.total || 0}</div>
          <div className="text-xs text-slate-500 mt-1">All-time subscription receipts</div>
        </Card>

        <Card className="border-l-4 border-l-indigo-600">
          <div className="text-xs font-semibold text-slate-500 uppercase">This Month</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">₹{revenue?.thisMonth || 0}</div>
          <div className="text-xs text-emerald-600 font-medium mt-1">Current monthly collection</div>
        </Card>
      </div>

      {/* Recent Payments Table */}
      <Card title="Recent Subscription Payments" subtitle="Real-time transaction log from owner Razorpay">
        {recentPayments.length === 0 ? (
          <div className="text-sm text-slate-400 py-4 text-center">No transactions recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-700 uppercase border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">School</th>
                  <th className="px-4 py-2.5">Amount</th>
                  <th className="px-4 py-2.5">Payment ID</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentPayments.map((p) => (
                  <tr key={p._id}>
                    <td className="px-4 py-3 text-slate-600">{new Date(p.createdAt).toLocaleDateString()}</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">{p.schoolId?.name || p.schoolName || 'School'}</td>
                    <td className="px-4 py-3 font-bold text-slate-900">₹{p.amount}</td>
                    <td className="px-4 py-3 font-mono text-slate-500">{p.razorpayPaymentId || 'N/A'}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
                        {p.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
