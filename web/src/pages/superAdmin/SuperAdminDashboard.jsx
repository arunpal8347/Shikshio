import React, { useState, useEffect } from 'react';
import { api } from '../../services/api.js';
import { Card } from '../../components/Card.jsx';
import { BarChart, DonutChart } from '../../components/Charts.jsx';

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

  const { schools, revenue, charts, recentPayments = [], upcomingExpiries = [], recentSignups = [] } = metrics || {};

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">SaaS Overview</h2>
          <p className="text-xs text-slate-500">Platform revenue, expiring subscriptions, and tenant health</p>
        </div>
      </div>

      {/* Metric Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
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
          <div className="text-xs font-semibold text-slate-500 uppercase">All-Time Revenue</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">₹{Number(revenue?.total || 0).toLocaleString('en-IN')}</div>
          <div className="text-xs text-slate-500 mt-1">Owner Razorpay + manual</div>
        </Card>

        <Card className="border-l-4 border-l-indigo-600">
          <div className="text-xs font-semibold text-slate-500 uppercase">This Month</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">₹{Number(revenue?.thisMonth || 0).toLocaleString('en-IN')}</div>
          <div className="text-xs text-emerald-600 font-medium mt-1">Year: ₹{Number(revenue?.thisYear || 0).toLocaleString('en-IN')}</div>
        </Card>

        <Card className="border-l-4 border-l-rose-500">
          <div className="text-xs font-semibold text-slate-500 uppercase">Expiring (30d)</div>
          <div className="text-2xl font-extrabold text-rose-600 mt-1">{upcomingExpiries.length}</div>
          <div className="text-xs text-slate-500 mt-1">Renewals due soon</div>
        </Card>
      </div>

      {/* Graphical Overview Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Monthly Subscription Revenue (Last 6 Months)" subtitle="Owner Razorpay + manual onboarding revenue">
          <BarChart
            data={charts?.monthlyRevenue || []}
            color="#4f46e5"
            formatValue={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
          />
        </Card>

        <Card title="School Tenants by Status" subtitle="Active vs paused, expired, and suspended schools">
          <DonutChart
            segments={charts?.schoolStatusBreakdown || []}
            centerLabel="Schools"
            centerValue={String(schools?.total || 0)}
          />
        </Card>
      </div>

      {/* Upcoming Expiries & Recent Signups */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Upcoming Subscription Expiries (Next 30 Days)" subtitle="Follow up for timely renewal">
          {upcomingExpiries.length === 0 ? (
            <div className="text-xs text-slate-400 py-4 text-center">No subscriptions expiring in the next 30 days.</div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {upcomingExpiries.map((s) => (
                <div key={s._id} className="py-2.5 flex justify-between items-center gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">{s.name}</div>
                    <div className="text-slate-500">{s.slug} • {s.adminEmail}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold shrink-0">
                    Ends {new Date(s.subscriptionEndsAt).toLocaleDateString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Latest School Onboardings" subtitle="Most recently created school tenants">
          {recentSignups.length === 0 ? (
            <div className="text-xs text-slate-400 py-4 text-center">No schools registered yet.</div>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {recentSignups.map((s) => (
                <div key={s._id} className="py-2.5 flex justify-between items-center gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">{s.name}</div>
                    <div className="text-slate-500">{s.slug} • {s.adminEmail}</div>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    s.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'
                  }`}>
                    {s.status}
                  </span>
                </div>
              ))}
            </div>
          )}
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
