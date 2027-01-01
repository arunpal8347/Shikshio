import React, { useState, useEffect } from 'react';
import { api } from '../../services/api.js';
import { Card, Button } from '../../components/Card.jsx';
import { Modal, Table } from '../../components/Modal.jsx';

export function SuperAdminSchools() {
  const [schools, setSchools] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Manual School Onboard modal
  const [createModal, setCreateModal] = useState(false);
  const [newSchool, setNewSchool] = useState({
    name: '',
    slug: '',
    adminName: '',
    adminEmail: '',
    adminMobile: '',
    city: '',
    state: '',
    durationDays: 365,
    amountPaid: 9999,
    reference: 'OFFLINE-ONBOARD',
  });

  // Quick Action Modal state
  const [selectedSchool, setSelectedSchool] = useState(null);
  const [actionType, setActionType] = useState(null);
  const [actionReason, setActionReason] = useState('');
  const [extendDays, setExtendDays] = useState(30);
  const [customPrice, setCustomPrice] = useState('');
  const [manualAmount, setManualAmount] = useState('');
  const [manualRef, setManualRef] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [notifyFlags, setNotifyFlags] = useState({
    absentNotificationsEnabled: false,
    feeReceiptEmailEnabled: true,
    feeReminderEnabled: true,
  });
  const [submitting, setSubmitting] = useState(false);

  // Full Remote School Support Console Modal
  const [supportModalOpen, setSupportModalOpen] = useState(false);
  const [supportTab, setSupportTab] = useState('overview'); // 'overview' | 'razorpay' | 'profile'
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportData, setSupportData] = useState(null);
  const [supportMsg, setSupportMsg] = useState('');
  const [supportErr, setSupportErr] = useState('');
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const [rzpForm, setRzpForm] = useState({
    keyId: '',
    keySecret: '',
    webhookSecret: '',
    mode: 'test',
    isEnabled: true,
  });

  const [profileForm, setProfileForm] = useState({
    name: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    phone: '',
    email: '',
    gstNumber: '',
    adminName: '',
    adminMobile: '',
    attendanceLockDays: 7,
  });

  const fetchSchools = async (overrideStatus = statusFilter) => {
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (overrideStatus) params.set('status', overrideStatus);
      const q = params.toString() ? `?${params.toString()}` : '';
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

  const openSupportConsole = async (schoolId, initialTab = 'overview') => {
    setSupportModalOpen(true);
    setSupportTab(initialTab);
    setSupportLoading(true);
    setSupportMsg('');
    setSupportErr('');
    try {
      const res = await api.get(`/super-admin/schools/${schoolId}`);
      const d = res.data.data;
      setSupportData(d);
      setRzpForm({
        keyId: '',
        keySecret: '',
        webhookSecret: '',
        mode: d.razorpaySettings?.mode || 'test',
        isEnabled: d.razorpaySettings?.isEnabled !== false,
      });
      setProfileForm({
        name: d.school?.name || '',
        address: d.school?.address || '',
        city: d.school?.city || '',
        state: d.school?.state || '',
        pincode: d.school?.pincode || '',
        phone: d.school?.phone || '',
        email: d.school?.email || '',
        gstNumber: d.school?.gstNumber || '',
        adminName: d.school?.adminName || '',
        adminMobile: d.school?.adminMobile || '',
        attendanceLockDays: d.school?.attendanceLockDays || 7,
      });
    } catch (err) {
      setSupportErr(err.response?.data?.message || 'Failed to load school diagnostics');
    } finally {
      setSupportLoading(false);
    }
  };

  const handleSaveSchoolRazorpay = async (e) => {
    e.preventDefault();
    if (!supportData?.school?._id) return;
    setSubmitting(true);
    setSupportMsg('');
    setSupportErr('');
    try {
      await api.put(`/super-admin/schools/${supportData.school._id}/razorpay`, rzpForm);
      setSupportMsg('School Razorpay credentials updated securely!');
      await openSupportConsole(supportData.school._id, 'razorpay');
    } catch (err) {
      setSupportErr(err.response?.data?.message || 'Failed to save school Razorpay settings');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleSchoolRazorpay = async () => {
    if (!supportData?.school?._id) return;
    const nextEnabled = !supportData.razorpaySettings?.isEnabled;
    setSubmitting(true);
    setSupportMsg('');
    setSupportErr('');
    try {
      const res = await api.patch(`/super-admin/schools/${supportData.school._id}/razorpay/toggle`, { enabled: nextEnabled });
      setSupportMsg(res.data.message || 'Online payment state updated');
      await openSupportConsole(supportData.school._id, 'razorpay');
    } catch (err) {
      setSupportErr(err.response?.data?.message || 'Failed to toggle school online payment');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTestSchoolRazorpay = async () => {
    if (!supportData?.school?._id) return;
    setSubmitting(true);
    setSupportMsg('');
    setSupportErr('');
    try {
      const res = await api.post(`/super-admin/schools/${supportData.school._id}/razorpay/test`);
      setSupportMsg(res.data.message || 'Connection test succeeded');
      await openSupportConsole(supportData.school._id, 'razorpay');
    } catch (err) {
      setSupportErr(err.response?.data?.message || 'Razorpay test failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveSchoolProfile = async (e) => {
    e.preventDefault();
    if (!supportData?.school?._id) return;
    setSubmitting(true);
    setSupportMsg('');
    setSupportErr('');
    try {
      await api.put(`/super-admin/schools/${supportData.school._id}/profile`, {
        ...profileForm,
        attendanceLockDays: Number(profileForm.attendanceLockDays),
      });
      setSupportMsg('School profile & attendance settings updated!');
      fetchSchools();
      await openSupportConsole(supportData.school._id, 'profile');
    } catch (err) {
      setSupportErr(err.response?.data?.message || 'Failed to update school profile');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlockUsers = async (forceLogoutAll = false) => {
    if (!supportData?.school?._id) return;
    setSubmitting(true);
    setSupportMsg('');
    setSupportErr('');
    try {
      const res = await api.post(`/super-admin/schools/${supportData.school._id}/unlock-users`, { forceLogoutAll });
      setSupportMsg(res.data.message || 'Accounts updated');
      await openSupportConsole(supportData.school._id, 'overview');
    } catch (err) {
      setSupportErr(err.response?.data?.message || 'Failed to unlock accounts');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await api.get('/super-admin/schools/export/csv', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'shikshio-schools-export.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 10000);
    } catch {
      alert('Failed to export schools CSV');
    }
  };

  const handleCreateSchool = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/super-admin/schools', {
        ...newSchool,
        durationDays: Number(newSchool.durationDays),
        amountPaid: Number(newSchool.amountPaid),
      });
      setCreateModal(false);
      setNewSchool({
        name: '',
        slug: '',
        adminName: '',
        adminEmail: '',
        adminMobile: '',
        city: '',
        state: '',
        durationDays: 365,
        amountPaid: 9999,
        reference: 'OFFLINE-ONBOARD',
      });
      fetchSchools();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create school');
    } finally {
      setSubmitting(false);
    }
  };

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
      } else if (actionType === 'admin_email') {
        await api.put(`/super-admin/schools/${selectedSchool._id}/admin-email`, {
          adminEmail: newAdminEmail.trim(),
          reason: actionReason,
        });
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

  const handleUnlockLogo = async (school) => {
    if (!window.confirm(`Allow ${school.name} to upload a new school logo?`)) return;
    try {
      await api.post(`/super-admin/schools/${school._id}/unlock-logo`);
      fetchSchools();
      if (supportModalOpen && supportData?.school?._id === school._id) {
        await openSupportConsole(school._id, supportTab);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to unlock logo');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Schools Directory &amp; Remote Support</h2>
          <p className="text-xs text-slate-500">Manage tenants, edit profiles, configure school Razorpay keys, unlock logins &amp; subscriptions</p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, slug, city..."
            className="px-3 py-1.5 text-sm border rounded-lg bg-white"
          />
          <Button size="sm" variant="outline" onClick={() => fetchSchools()}>Search</Button>
          <Button size="sm" variant="outline" onClick={handleExportCsv}>Export CSV</Button>
          <Button size="sm" onClick={() => setCreateModal(true)}>+ Onboard School</Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { key: '', label: 'All' },
          { key: 'active', label: 'Active' },
          { key: 'paused', label: 'Paused' },
          { key: 'expired', label: 'Expired' },
          { key: 'suspended', label: 'Suspended' },
        ].map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => { setStatusFilter(f.key); fetchSchools(f.key); }}
            className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
              statusFilter === f.key
                ? 'bg-primary-600 text-white border-primary-600'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <Card>
        {loading ? (
          <div className="p-6 text-center text-xs text-slate-500">Loading schools...</div>
        ) : (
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
                  <button
                    onClick={() => openSupportConsole(s._id, 'overview')}
                    className="px-2.5 py-1 rounded bg-primary-50 text-primary-700 hover:bg-primary-100 font-semibold"
                  >
                    Manage / Support
                  </button>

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
                    onClick={() => {
                      setSelectedSchool(s);
                      setNewAdminEmail(s.adminEmail || '');
                      setActionType('admin_email');
                    }}
                    className="text-blue-700 hover:underline font-medium"
                  >
                    Admin Email
                  </button>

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
        )}
      </Card>

      {/* Remote Support Console Modal */}
      <Modal
        isOpen={supportModalOpen}
        onClose={() => setSupportModalOpen(false)}
        maxWidth="max-w-3xl"
        title={supportData?.school ? `Remote Support Console — ${supportData.school.name} (${supportData.school.slug})` : 'School Support Console'}
      >
        {supportLoading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading school diagnostics...</div>
        ) : (
          <div className="space-y-4">
            {/* Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
              {[
                { id: 'overview', label: '📊 Health & Users' },
                { id: 'razorpay', label: '💳 School Razorpay (View & Edit)' },
                { id: 'profile', label: '🏫 School Profile & Settings' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSupportTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    supportTab === t.id
                      ? 'bg-primary-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {supportMsg && (
              <div className="p-2.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-medium">
                ✓ {supportMsg}
              </div>
            )}
            {supportErr && (
              <div className="p-2.5 bg-rose-50 text-rose-800 border border-rose-200 rounded-lg text-xs font-medium">
                ✕ {supportErr}
              </div>
            )}

            {supportTab === 'overview' && supportData && (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase">Students</div>
                    <div className="text-lg font-extrabold text-slate-900">{supportData.stats?.studentCount || 0}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase">Faculty</div>
                    <div className="text-lg font-extrabold text-slate-900">{supportData.stats?.teacherCount || 0}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase">Parents</div>
                    <div className="text-lg font-extrabold text-slate-900">{supportData.stats?.parentCount || 0}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase">Classes</div>
                    <div className="text-lg font-extrabold text-slate-900">{supportData.stats?.classCount || 0}</div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-semibold text-slate-500 uppercase">Fees Collected</div>
                    <div className="text-lg font-extrabold text-emerald-700">₹{Number(supportData.stats?.totalFeesCollected || 0).toLocaleString('en-IN')}</div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" loading={submitting} onClick={() => handleUnlockUsers(false)}>
                    Unlock Locked Accounts
                  </Button>
                  <Button size="sm" variant="danger" loading={submitting} onClick={() => handleUnlockUsers(true)}>
                    Force Logout All Sessions
                  </Button>
                  {supportData.school?.logoLocked && (
                    <Button size="sm" variant="outline" onClick={() => handleUnlockLogo(supportData.school)}>
                      Unlock School Logo
                    </Button>
                  )}
                </div>

                <div>
                  <div className="font-bold text-slate-800 mb-2">Admin &amp; Accountant Accounts</div>
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] border-b">
                        <tr>
                          <th className="px-3 py-2">Name / Role</th>
                          <th className="px-3 py-2">Login / Email</th>
                          <th className="px-3 py-2">Last Login</th>
                          <th className="px-3 py-2">State</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(supportData.staffUsers || []).map((u) => (
                          <tr key={u._id}>
                            <td className="px-3 py-2">
                              <div className="font-semibold text-slate-900">{u.name}</div>
                              <div className="text-[10px] text-slate-500 uppercase">{u.role}</div>
                            </td>
                            <td className="px-3 py-2 font-mono text-[11px]">{u.email || u.loginId}</td>
                            <td className="px-3 py-2 text-slate-500">
                              {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('en-IN') : 'Never'}
                            </td>
                            <td className="px-3 py-2">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                u.isLocked ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'
                              }`}>
                                {u.isLocked ? 'LOCKED' : u.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {supportData.recentAuditLogs?.length > 0 && (
                  <div>
                    <div className="font-bold text-slate-800 mb-2">Recent School Audit Activity</div>
                    <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100">
                      {supportData.recentAuditLogs.map((log) => (
                        <div key={log._id} className="px-3 py-2 flex justify-between items-center gap-2 text-[11px]">
                          <div>
                            <span className="font-mono font-semibold text-slate-800">{log.action}</span>
                            <span className="text-slate-500 ml-2">by {log.userName || log.userRole}</span>
                          </div>
                          <span className="text-slate-400 shrink-0">{new Date(log.createdAt).toLocaleString('en-IN')}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {supportTab === 'razorpay' && supportData && (
              <div className="space-y-4 text-xs">
                <div className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
                  supportData.razorpaySettings?.isConfigured
                    ? (supportData.razorpaySettings?.isEnabled ? 'bg-emerald-50 border-emerald-200' : 'bg-slate-100 border-slate-300')
                    : 'bg-amber-50 border-amber-200'
                }`}>
                  <div>
                    <div className="font-bold uppercase text-slate-900">
                      {supportData.razorpaySettings?.isConfigured
                        ? (supportData.razorpaySettings.isEnabled
                            ? `ACTIVE (${supportData.razorpaySettings.mode.toUpperCase()} MODE)`
                            : `PAUSED BY SCHOOL / ADMIN (${supportData.razorpaySettings.mode.toUpperCase()})`)
                        : 'NOT CONFIGURED YET'}
                    </div>
                    <div className="text-slate-600 mt-0.5">
                      Masked Key ID: <span className="font-mono font-bold">{supportData.razorpaySettings?.maskedKeyId || 'None'}</span>
                      {supportData.razorpaySettings?.lastTestedAt && (
                        <span className="ml-2 text-slate-500">
                          • Last test: {supportData.razorpaySettings.testResult || 'OK'}
                        </span>
                      )}
                    </div>
                  </div>
                  {supportData.razorpaySettings?.isConfigured && (
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant={supportData.razorpaySettings.isEnabled ? 'danger' : 'primary'}
                        loading={submitting}
                        onClick={handleToggleSchoolRazorpay}
                      >
                        {supportData.razorpaySettings.isEnabled ? 'Turn OFF Online Pay' : 'Turn ON Online Pay'}
                      </Button>
                      <Button size="sm" variant="outline" loading={submitting} onClick={handleTestSchoolRazorpay}>
                        Test Connection
                      </Button>
                    </div>
                  )}
                </div>

                {supportData.razorpaySettings?.webhookUrl && (
                  <div className="p-3 bg-slate-900 text-emerald-400 font-mono text-[11px] rounded-lg break-all flex justify-between items-center gap-2">
                    <span>{supportData.razorpaySettings.webhookUrl}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(supportData.razorpaySettings.webhookUrl);
                        setCopiedWebhook(true);
                        setTimeout(() => setCopiedWebhook(false), 2000);
                      }}
                      className="px-2.5 py-1 rounded bg-slate-700 hover:bg-slate-600 text-white shrink-0"
                    >
                      {copiedWebhook ? '✓ Copied!' : 'Copy Webhook'}
                    </button>
                  </div>
                )}

                <form onSubmit={handleSaveSchoolRazorpay} className="space-y-3 border border-slate-200 rounded-xl p-4">
                  <div className="font-bold text-slate-800">Configure / Fix School Razorpay Keys</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Razorpay Key ID *</label>
                      <input
                        type="text"
                        required
                        value={rzpForm.keyId}
                        onChange={(e) => setRzpForm((p) => ({ ...p, keyId: e.target.value }))}
                        placeholder="rzp_live_... or rzp_test_..."
                        className="w-full px-3 py-2 border rounded-lg text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">Mode</label>
                      <select
                        value={rzpForm.mode}
                        onChange={(e) => setRzpForm((p) => ({ ...p, mode: e.target.value }))}
                        className="w-full px-3 py-2 border rounded-lg text-xs"
                      >
                        <option value="test">Test Mode</option>
                        <option value="live">Live Mode</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Key Secret {supportData.razorpaySettings?.isConfigured ? '(Leave blank to keep existing)' : '*'}
                      </label>
                      <input
                        type="password"
                        required={!supportData.razorpaySettings?.isConfigured}
                        value={rzpForm.keySecret}
                        onChange={(e) => setRzpForm((p) => ({ ...p, keySecret: e.target.value }))}
                        placeholder="Paste Key Secret"
                        className="w-full px-3 py-2 border rounded-lg text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Webhook Secret {supportData.razorpaySettings?.isConfigured ? '(Leave blank to keep existing)' : '*'}
                      </label>
                      <input
                        type="password"
                        required={!supportData.razorpaySettings?.isConfigured}
                        value={rzpForm.webhookSecret}
                        onChange={(e) => setRzpForm((p) => ({ ...p, webhookSecret: e.target.value }))}
                        placeholder="Paste Webhook Secret"
                        className="w-full px-3 py-2 border rounded-lg text-xs font-mono"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rzpForm.isEnabled}
                      onChange={(e) => setRzpForm((p) => ({ ...p, isEnabled: e.target.checked }))}
                    />
                    <span>Enable online fee collection for this school immediately</span>
                  </label>
                  <div className="flex justify-end">
                    <Button type="submit" size="sm" loading={submitting}>Save School Razorpay Gateway</Button>
                  </div>
                </form>
              </div>
            )}

            {supportTab === 'profile' && supportData && (
              <form onSubmit={handleSaveSchoolProfile} className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">School Name *</label>
                    <input type="text" required value={profileForm.name} onChange={(e) => setProfileForm((p) => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 border rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">School Contact Email</label>
                    <input type="email" value={profileForm.email} onChange={(e) => setProfileForm((p) => ({ ...p, email: e.target.value }))} className="w-full px-3 py-2 border rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Admin Name *</label>
                    <input type="text" required value={profileForm.adminName} onChange={(e) => setProfileForm((p) => ({ ...p, adminName: e.target.value }))} className="w-full px-3 py-2 border rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Admin Mobile</label>
                    <input type="text" value={profileForm.adminMobile} onChange={(e) => setProfileForm((p) => ({ ...p, adminMobile: e.target.value }))} className="w-full px-3 py-2 border rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">School Phone</label>
                    <input type="text" value={profileForm.phone} onChange={(e) => setProfileForm((p) => ({ ...p, phone: e.target.value }))} className="w-full px-3 py-2 border rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Attendance Lock Window (Days)</label>
                    <input type="number" min="1" max="90" value={profileForm.attendanceLockDays} onChange={(e) => setProfileForm((p) => ({ ...p, attendanceLockDays: e.target.value }))} className="w-full px-3 py-2 border rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">City</label>
                    <input type="text" value={profileForm.city} onChange={(e) => setProfileForm((p) => ({ ...p, city: e.target.value }))} className="w-full px-3 py-2 border rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">State / GSTIN</label>
                    <div className="grid grid-cols-2 gap-2">
                      <input type="text" placeholder="State" value={profileForm.state} onChange={(e) => setProfileForm((p) => ({ ...p, state: e.target.value }))} className="w-full px-3 py-2 border rounded-lg" />
                      <input type="text" placeholder="GSTIN" value={profileForm.gstNumber} onChange={(e) => setProfileForm((p) => ({ ...p, gstNumber: e.target.value }))} className="w-full px-3 py-2 border rounded-lg uppercase" />
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Full Campus Address</label>
                  <textarea rows={2} value={profileForm.address} onChange={(e) => setProfileForm((p) => ({ ...p, address: e.target.value }))} className="w-full px-3 py-2 border rounded-lg" />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" size="sm" loading={submitting}>Save School Profile</Button>
                </div>
              </form>
            )}
          </div>
        )}
      </Modal>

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

          {actionType === 'admin_email' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">New School Admin OTP Gmail *</label>
              <input
                type="email"
                required
                value={newAdminEmail}
                onChange={(e) => setNewAdminEmail(e.target.value)}
                placeholder="principal@school.com"
                className="w-full px-3 py-2 text-sm border rounded-lg"
              />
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

      {/* Manual School Onboarding Modal */}
      <Modal isOpen={createModal} onClose={() => setCreateModal(false)} title="Manual School Onboarding">
        <form onSubmit={handleCreateSchool} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">School Name *</label>
              <input type="text" required value={newSchool.name} onChange={(e) => setNewSchool((p) => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 text-xs border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subdomain Slug *</label>
              <input type="text" required value={newSchool.slug} onChange={(e) => setNewSchool((p) => ({ ...p, slug: e.target.value.toLowerCase() }))} placeholder="sunrise-public" className="w-full px-3 py-2 text-xs border rounded-lg" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Admin Name *</label>
              <input type="text" required value={newSchool.adminName} onChange={(e) => setNewSchool((p) => ({ ...p, adminName: e.target.value }))} className="w-full px-3 py-2 text-xs border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Admin OTP Email *</label>
              <input type="email" required value={newSchool.adminEmail} onChange={(e) => setNewSchool((p) => ({ ...p, adminEmail: e.target.value }))} className="w-full px-3 py-2 text-xs border rounded-lg" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mobile *</label>
              <input type="tel" required value={newSchool.adminMobile} onChange={(e) => setNewSchool((p) => ({ ...p, adminMobile: e.target.value }))} className="w-full px-3 py-2 text-xs border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Days *</label>
              <input type="number" min="1" required value={newSchool.durationDays} onChange={(e) => setNewSchool((p) => ({ ...p, durationDays: e.target.value }))} className="w-full px-3 py-2 text-xs border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount (INR)</label>
              <input type="number" min="0" value={newSchool.amountPaid} onChange={(e) => setNewSchool((p) => ({ ...p, amountPaid: e.target.value }))} className="w-full px-3 py-2 text-xs border rounded-lg" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setCreateModal(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={submitting}>Create &amp; Activate School</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
