import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../../services/api.js';
import { Card, Button } from '../../../components/Card.jsx';
import { BarChart, AreaTrendChart, DonutChart } from '../../../components/Charts.jsx';
import { env } from '../../../config/env.js';

export function AdminDashboard() {
  const [data, setData] = useState(null);
  const [neverLoggedIn, setNeverLoggedIn] = useState([]);
  const [loading, setLoading] = useState(true);
  const [renewing, setRenewing] = useState(false);

  const loadDashboard = async () => {
    try {
      const [dashRes, usersRes] = await Promise.all([
        api.get('/dashboard'),
        api.get('/users/never-logged-in').catch(() => ({ data: { data: [] } })),
      ]);
      setData(dashRes.data.data);
      setNeverLoggedIn(usersRes.data.data || []);
    } catch (err) {
      console.error('Failed to load admin dashboard', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleRenewSubscription = async () => {
    setRenewing(true);
    try {
      const orderRes = await api.post('/subscription/renew/order', {});
      const { orderId, amount, currency, keyId } = orderRes.data.data;

      const options = {
        key: keyId,
        amount: Math.round(amount * 100),
        currency,
        name: env.APP_NAME,
        description: 'School Subscription Renewal',
        order_id: orderId,
        handler: async (response) => {
          try {
            await api.post('/subscription/renew/verify', {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            alert('Subscription renewed successfully!');
            loadDashboard();
          } catch (err) {
            alert(err.response?.data?.message || 'Renewal verification failed');
          }
        },
        theme: { color: '#1e3a8a' },
      };

      if (window.Razorpay) {
        const rzp = new window.Razorpay(options);
        rzp.open();
      } else {
        alert('Razorpay Checkout SDK not loaded.');
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to initiate renewal');
    } finally {
      setRenewing(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading school dashboard...</div>;
  }

  const { metrics, charts, subscription, recentNotices = [] } = data || {};
  const fees = metrics?.fees || {};
  const isExpiringOrExpired =
    subscription?.status === 'expired' ||
    (subscription?.expiresAt && new Date(subscription.expiresAt).getTime() - Date.now() < 30 * 86400000);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">School Admin Portal</h2>
          <p className="text-xs text-slate-500">School overview, attendance summary and fee metrics</p>
        </div>
        {subscription && (
          <div className="flex items-center gap-3">
            <div className="text-right">
              <span className={`px-2.5 py-1 text-xs font-bold rounded-full uppercase ${
                subscription.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
              }`}>
                {subscription.status}
              </span>
              <div className="text-[11px] text-slate-400 mt-1">
                Expires: {subscription.expiresAt ? new Date(subscription.expiresAt).toLocaleDateString() : 'N/A'}
              </div>
            </div>
            {isExpiringOrExpired && (
              <Button size="sm" loading={renewing} onClick={handleRenewSubscription}>
                Renew Subscription
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="border-l-4 border-l-primary-600">
          <div className="text-xs font-semibold text-slate-500 uppercase">Total Students</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{metrics?.totalStudents || 0}</div>
          <Link to="/students" className="text-xs text-primary-600 hover:underline font-medium mt-1 inline-block">
            Manage Students →
          </Link>
        </Card>

        <Card className="border-l-4 border-l-indigo-600">
          <div className="text-xs font-semibold text-slate-500 uppercase">Total Faculty</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{metrics?.totalTeachers || 0}</div>
          <Link to="/teachers" className="text-xs text-indigo-600 hover:underline font-medium mt-1 inline-block">
            Manage Teachers →
          </Link>
        </Card>

        <Card className="border-l-4 border-l-emerald-600">
          <div className="text-xs font-semibold text-slate-500 uppercase">Fee Collection</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">₹{fees?.totalCollected || 0}</div>
          <div className="text-xs text-slate-500 mt-1">
            Pending: <span className="text-rose-600 font-semibold">₹{fees?.totalPending || 0}</span>
          </div>
        </Card>

        <Card className="border-l-4 border-l-amber-500">
          <div className="text-xs font-semibold text-slate-500 uppercase">Today Attendance</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">
            {metrics?.studentAttendanceToday?.percentage ?? 0}%
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {metrics?.studentAttendanceToday?.present || 0} / {metrics?.studentAttendanceToday?.total || 0} marked
          </div>
        </Card>
      </div>

      {/* Graphical Overview Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="7-Day Student Attendance Trend (%)" subtitle="Daily school-wide attendance percentage">
          <AreaTrendChart
            data={charts?.attendance7Days || []}
            color="#10b981"
            maxFixed={100}
            formatValue={(v) => `${v}%`}
          />
        </Card>

        <Card title="Fee Collection Overview" subtitle="Collected fees vs outstanding student balance">
          <DonutChart
            segments={[
              { label: 'Collected Fees', value: fees?.totalCollected || 0, color: '#10b981' },
              { label: 'Pending Balance', value: fees?.totalPending || 0, color: '#f43f5e' },
            ]}
            centerLabel="Total Billed"
            centerValue={`₹${Number((fees?.totalCollected || 0) + (fees?.totalPending || 0)).toLocaleString('en-IN')}`}
            formatValue={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
          />
        </Card>

        <Card title="Monthly Fee Collection (Last 6 Months)" subtitle="Captured online & offline fee payments">
          <BarChart
            data={charts?.monthlyFeeCollection || []}
            color="#2563eb"
            formatValue={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
          />
        </Card>

        <Card title="Active Students by Class" subtitle="Class-wise enrolled student distribution">
          <BarChart
            data={charts?.classDistribution || []}
            color="#6366f1"
            emptyText="No class enrollment data yet"
          />
        </Card>
      </div>

      {/* Quick Access Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Link to="/students" className="p-4 bg-white border border-slate-200 rounded-xl hover:shadow-md transition text-center">
          <div className="text-2xl mb-1">🎓</div>
          <div className="font-semibold text-sm text-slate-800">Students & Bulk Upload</div>
        </Link>
        <Link to="/attendance" className="p-4 bg-white border border-slate-200 rounded-xl hover:shadow-md transition text-center">
          <div className="text-2xl mb-1">📅</div>
          <div className="font-semibold text-sm text-slate-800">Daily Attendance</div>
        </Link>
        <Link to="/fees" className="p-4 bg-white border border-slate-200 rounded-xl hover:shadow-md transition text-center">
          <div className="text-2xl mb-1">💳</div>
          <div className="font-semibold text-sm text-slate-800">Fees & Receipts</div>
        </Link>
        <Link to="/settings/payment" className="p-4 bg-white border border-slate-200 rounded-xl hover:shadow-md transition text-center">
          <div className="text-2xl mb-1">⚙️</div>
          <div className="font-semibold text-sm text-slate-800">Razorpay Setup</div>
        </Link>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Never Logged In Widget */}
        <Card title="Accounts That Have Never Logged In" subtitle={`${neverLoggedIn.length} user(s) still on temporary default passwords`}>
          {neverLoggedIn.length === 0 ? (
            <div className="text-sm text-slate-400 py-4 text-center">All onboarded users have logged in at least once.</div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
              {neverLoggedIn.slice(0, 15).map((u) => (
                <div key={u._id} className="py-2 flex justify-between items-center text-xs">
                  <div>
                    <span className="font-semibold text-slate-900">{u.name}</span>
                    <span className="ml-2 px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded capitalize text-[10px]">{u.role}</span>
                  </div>
                  <div className="font-mono text-slate-500">{u.loginId}</div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Notices */}
        <Card title="Recent Notices" subtitle="Active announcements published to the school">
          {recentNotices.length === 0 ? (
            <div className="text-sm text-slate-400 py-4 text-center">No notices posted.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentNotices.map((n) => (
                <div key={n._id} className="py-3">
                  <div className="flex justify-between items-start">
                    <h4 className="font-semibold text-sm text-slate-900">{n.title}</h4>
                    <span className="text-xs text-slate-400">{new Date(n.publishedAt).toLocaleDateString()}</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{n.content}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
