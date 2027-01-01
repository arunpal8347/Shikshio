import React, { useState, useEffect } from 'react';
import { api } from '../../../services/api.js';
import { downloadReceiptPdf, viewReceiptPdf } from '../../../utils/downloadReceipt.js';
import { Card, Button } from '../../../components/Card.jsx';
import { BarChart, DonutChart } from '../../../components/Charts.jsx';
import { Table } from '../../../components/Modal.jsx';

export function AccountantDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadDashboard() {
      try {
        const res = await api.get('/dashboard');
        setData(res.data.data);
      } catch (err) {
        console.error('Failed to load accountant dashboard', err);
      } finally {
        setLoading(false);
      }
    }
    loadDashboard();
  }, []);

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading accounting metrics...</div>;
  }

  const { metrics, charts, recentPayments = [] } = data || {};

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Fee Accounting Dashboard</h2>
        <p className="text-xs text-slate-500">Daily collections, overdue ledger balances, and payment audit</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="border-l-4 border-l-emerald-600">
          <div className="text-xs font-semibold text-slate-500 uppercase">Today's Collection</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">₹{metrics?.todayCollection || 0}</div>
        </Card>

        <Card className="border-l-4 border-l-primary-600">
          <div className="text-xs font-semibold text-slate-500 uppercase">This Month</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">₹{metrics?.monthCollection || 0}</div>
        </Card>

        <Card className="border-l-4 border-l-rose-600">
          <div className="text-xs font-semibold text-slate-500 uppercase">Total Outstanding</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">₹{metrics?.totalPending || 0}</div>
        </Card>

        <Card className="border-l-4 border-l-amber-500">
          <div className="text-xs font-semibold text-slate-500 uppercase">Defaulters Count</div>
          <div className="text-2xl font-extrabold text-slate-900 mt-1">{metrics?.defaultersCount || 0}</div>
        </Card>
      </div>

      {/* Graphical Overview Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Monthly Fee Collections (Last 6 Months)" subtitle="Captured payments trend">
          <BarChart
            data={charts?.monthlyFeeCollection || []}
            color="#059669"
            formatValue={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
          />
        </Card>

        <Card title="Collection by Payment Mode" subtitle="Online Razorpay vs Cash / UPI / Cheque">
          <DonutChart
            segments={charts?.modeBreakdown || []}
            centerLabel="Collected"
            centerValue={`₹${Number(metrics?.totalCollected || 0).toLocaleString('en-IN')}`}
            formatValue={(v) => `₹${Number(v).toLocaleString('en-IN')}`}
          />
        </Card>
      </div>

      <Card title="Recent Fee Collections" subtitle="Captured payments across cash, UPI and online gateway">
        <Table headers={['Receipt / Date', 'Student', 'Amount (INR)', 'Mode', 'Status', 'Receipt']}>
          {recentPayments.map((p) => (
            <tr key={p._id} className="hover:bg-slate-50">
              <td className="px-4 py-3">
                <div className="font-semibold text-xs text-slate-900">{p.receiptNo || 'REC-OFFLINE'}</div>
                <div className="text-[11px] text-slate-400">{new Date(p.verifiedAt || p.createdAt).toLocaleDateString()}</div>
              </td>
              <td className="px-4 py-3 text-xs text-slate-800 font-medium">
                {p.studentId?.name || 'Student'} ({p.studentId?.admissionNo || 'N/A'})
              </td>
              <td className="px-4 py-3 font-bold text-slate-900 text-xs">₹{p.amount}</td>
              <td className="px-4 py-3 font-mono text-xs uppercase text-slate-600">{p.mode}</td>
              <td className="px-4 py-3">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-100 text-emerald-800">
                  {p.status}
                </span>
              </td>
              <td className="px-4 py-3">
                {p.receiptId ? (
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      onClick={() => viewReceiptPdf(p.receiptId).catch(() => alert('Failed to open receipt'))}
                    >
                      👁️ View
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      onClick={() => downloadReceiptPdf(p.receiptId, p.receiptNo).catch(() => alert('Failed to download receipt'))}
                    >
                      📄 PDF
                    </Button>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-400">—</span>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
