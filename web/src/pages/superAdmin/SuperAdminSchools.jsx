import React, { useState, useEffect } from 'react';
import { api } from '../../services/api.js';
import { Card, Button } from '../../components/Card.jsx';
import { Modal, Table } from '../../components/Modal.jsx';

export function SuperAdminSchools() {
  const [schools, setSchools] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Modal actions
  const [selectedSchool, setSelectedSchool] = useState(null);
  const [actionType, setActionType] = useState(null); // 'pause' | 'resume' | 'suspend' | 'extend' | 'custom_price' | 'manual_payment' | 'notifications'
  const [actionReason, setActionReason] = useState('');
  const [extendDays, setExtendDays] = useState(30);
  const [customPrice, setCustomPrice] = useState('');
  const [manualAmount, setManualAmount] = useState('');
  const [manualRef, setManualRef] = useState('');
  const [notifyFlags, setNotifyFlags] = useState({
    absentNotificationsEnabled: false,
    feeReceiptEmailEnabled: true,
    feeReminderEnabled: true,
  });
  const [submitting, setSubmitting] = useState(false);

  const fetchSchools = async () => {
    try {
      const q = search ? `?search=${encodeURIComponent(search)}` : '';
      const res = await api.get(`/super-admin/schools${q}`);
      setSchools(Array.isArray(res.data.data) ? res.data.data : res.data.data?.schools || []);
    } catch (err) {
      console.error('Failed to load schools', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSchools();
  }, []);

  const handleAction = async () => {
    if (!selectedSchool || !actionType) return;
    setSubmitting(true);

    try {
      if (actionType === 'pause') {
        await api.post(`/super-admin/schools/${selectedSchool._id}/pause`, { reason: actionReason });
      } else if (actionType === 'resume') {
        await api.post(`/super-admin/schools/${selectedSchool._id}/resume`);
      } else if (actionType === 'suspend') {
        await api.post(`/super-admin/schools/${selectedSchool._id}/suspend`, { reason: actionReason });
      } else if (actionType === 'extend') {
        await api.post(`/super-admin/schools/${selectedSchool._id}/extend`, { days: Number(extendDays), reason: actionReason });
      } else if (actionType === 'custom_price') {
        await api.post(`/super-admin/schools/${selectedSchool._id}/custom-price`, { price: Number(customPrice), reason: actionReason });
      } else if (actionType === 'manual_payment') {
        await api.post(`/super-admin/schools/${selectedSchool._id}/manual-payment`, {
          amount: Number(manualAmount),
          reference: manualRef,
          reason: actionReason,
          durationDays: Number(extendDays),
        });
      } else if (actionType === 'notifications') {
        await api.put(`/super-admin/schools/${selectedSchool._id}/notifications`, notifyFlags);
      }

      setActionType(null);
      setSelectedSchool(null);
      setActionReason('');
      setManualAmount('');
      setManualRef('');
      fetchSchools();
    } catch (err) {
      alert(err.response?.data?.message || 'Operation failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetAdminPassword = async (school) => {
    if (!window.confirm(`Generate a one-time password reset link for ${school.name}'s admin?`)) return;
    try {
      const res = await api.post(`/super-admin/schools/${school._id}/reset-admin-password`);
      const { resetUrl, adminEmail } = res.data.data;
      alert(`Reset link generated for ${adminEmail}:\n\n${resetUrl}`);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to generate reset link');
    }
  };

  const handleUnlockLogo = async (school) => {
    if (!window.confirm(`Allow ${school.name} to upload a new school logo?`)) return;
    try {
      await api.post(`/super-admin/schools/${school._id}/unlock-logo`);
      fetchSchools();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to unlock logo');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Schools Directory</h2>
          <p className="text-xs text-slate-500">Manage all registered school tenants, subscriptions, and pricing</p>
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, slug, city..."
            className="px-3 py-1.5 text-sm border rounded-lg bg-white"
          />
          <Button size="sm" variant="outline" onClick={fetchSchools}>Search</Button>
        </div>
      </div>

      <Card>
        <Table headers={['School Name', 'Subdomain', 'Status', 'Expiry Date', 'Custom Price', 'Actions']}>
          {schools.map((s) => (
            <tr key={s._id} className="hover:bg-slate-50">
              <td className="px-4 py-3">
                <div className="font-semibold text-slate-900">{s.name}</div>
                <div className="text-xs text-slate-400">{s.adminEmail || s.email}</div>
              </td>
              <td className="px-4 py-3 font-mono text-xs text-primary-600 font-semibold">
                {s.slug}
              </td>
              <td className="px-4 py-3">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    s.status === 'active'
                      ? 'bg-emerald-100 text-emerald-800'
                      : s.status === 'paused'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {s.status}
                </span>
              </td>
              <td className="px-4 py-3 text-xs text-slate-600">
                {s.subscriptionEndsAt ? new Date(s.subscriptionEndsAt).toLocaleDateString() : 'N/A'}
              </td>
              <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                {s.customPrice != null ? `₹${s.customPrice}` : 'Standard'}
              </td>
              <td className="px-4 py-3 text-xs space-x-2 whitespace-nowrap">
                {s.status === 'active' ? (
                  <button
                    onClick={() => { setSelectedSchool(s); setActionType('pause'); }}
                    className="text-amber-600 hover:underline font-medium"
                  >
                    Pause
                  </button>
                ) : ['paused', 'suspended'].includes(s.status) ? (
                  <button
                    onClick={() => { setSelectedSchool(s); setActionType('resume'); }}
                    className="text-emerald-600 hover:underline font-medium"
                  >
                    Resume
                  </button>
                ) : null}

                <button
                  onClick={() => { setSelectedSchool(s); setActionType('extend'); }}
                  className="text-primary-600 hover:underline font-medium"
                >
                  Extend
                </button>

                <button
                  onClick={() => { setSelectedSchool(s); setActionType('custom_price'); }}
                  className="text-indigo-600 hover:underline font-medium"
                >
                  Price
                </button>

                <button
                  onClick={() => { setSelectedSchool(s); setActionType('manual_payment'); setExtendDays(365); }}
                  className="text-emerald-700 hover:underline font-medium"
                >
                  Manual Pay
                </button>

                <button
                  onClick={() => handleResetAdminPassword(s)}
                  className="text-rose-600 hover:underline font-medium"
                >
                  Reset Admin
                </button>

                {s.logoLocked && (
                  <button
                    onClick={() => handleUnlockLogo(s)}
                    className="text-amber-700 hover:underline font-medium"
                  >
                    Unlock Logo
                  </button>
                )}

                <button
                  onClick={() => {
                    setSelectedSchool(s);
                    setNotifyFlags({
                      absentNotificationsEnabled: Boolean(s.absentNotificationsEnabled),
                      feeReceiptEmailEnabled: s.feeReceiptEmailEnabled !== false,
                      feeReminderEnabled: s.feeReminderEnabled !== false,
                    });
                    setActionType('notifications');
                  }}
                  className="text-slate-700 hover:underline font-medium"
                >
                  Emails
                </button>
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      {/* Action Modal */}
      <Modal
        isOpen={!!actionType}
        onClose={() => setActionType(null)}
        title={`School Action: ${actionType?.replace('_', ' ').toUpperCase()}`}
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-500">
            Target school: <span className="font-semibold text-slate-800">{selectedSchool?.name}</span> ({selectedSchool?.slug})
          </p>

          {(actionType === 'extend' || actionType === 'manual_payment') && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Days to Extend</label>
              <input
                type="number"
                min="1"
                value={extendDays}
                onChange={(e) => setExtendDays(e.target.value)}
                className="w-full px-3 py-2 text-sm border rounded-lg"
              />
            </div>
          )}

          {actionType === 'manual_payment' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Amount Paid (INR) *</label>
                <input
                  type="number"
                  min="0"
                  required
                  value={manualAmount}
                  onChange={(e) => setManualAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm border rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Reference / UTR *</label>
                <input
                  type="text"
                  required
                  value={manualRef}
                  onChange={(e) => setManualRef(e.target.value)}
                  placeholder="NEFT-123456"
                  className="w-full px-3 py-2 text-sm border rounded-lg"
                />
              </div>
            </div>
          )}

          {actionType === 'custom_price' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Custom Price (INR)</label>
              <input
                type="number"
                min="0"
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value)}
                placeholder="e.g. 7999"
                className="w-full px-3 py-2 text-sm border rounded-lg"
              />
            </div>
          )}

          {actionType === 'notifications' && (
            <div className="space-y-2.5 text-xs">
              <label className="flex items-center justify-between p-2.5 border rounded-lg cursor-pointer">
                <span>Absent Attendance Emails</span>
                <input
                  type="checkbox"
                  checked={notifyFlags.absentNotificationsEnabled}
                  onChange={(e) => setNotifyFlags((p) => ({ ...p, absentNotificationsEnabled: e.target.checked }))}
                />
              </label>
              <label className="flex items-center justify-between p-2.5 border rounded-lg cursor-pointer">
                <span>Fee Receipt Emails</span>
                <input
                  type="checkbox"
                  checked={notifyFlags.feeReceiptEmailEnabled}
                  onChange={(e) => setNotifyFlags((p) => ({ ...p, feeReceiptEmailEnabled: e.target.checked }))}
                />
              </label>
              <label className="flex items-center justify-between p-2.5 border rounded-lg cursor-pointer">
                <span>Fee Reminder Emails</span>
                <input
                  type="checkbox"
                  checked={notifyFlags.feeReminderEnabled}
                  onChange={(e) => setNotifyFlags((p) => ({ ...p, feeReminderEnabled: e.target.checked }))}
                />
              </label>
            </div>
          )}

          {actionType !== 'resume' && actionType !== 'notifications' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reason / Notes *</label>
              <textarea
                required
                rows={3}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="Provide a reason for this audit log entry..."
                className="w-full px-3 py-2 text-sm border rounded-lg"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setActionType(null)}>Cancel</Button>
            <Button size="sm" loading={submitting} onClick={handleAction}>Confirm</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
