import React, { useState, useEffect } from 'react';
import { api } from '../../../services/api.js';
import { useSubdomain } from '../../../context/SubdomainContext.jsx';
import { useTheme } from '../../../context/ThemeContext.jsx';
import { Card, Button } from '../../../components/Card.jsx';

export function SettingsPage() {
  const { refreshSchoolInfo } = useSubdomain();
  const { theme, setTheme } = useTheme();
  const [school, setSchool] = useState(null);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [attendanceLockDays, setAttendanceLockDays] = useState(7);
  const [absentNotificationsEnabled, setAbsentNotificationsEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoFile, setLogoFile] = useState(null);
  const [message, setMessage] = useState('');

  const loadSettings = async () => {
    try {
      const res = await api.get('/settings/school');
      const s = res.data.data;
      setSchool(s);
      setName(s.name || '');
      setAddress(s.address || '');
      setPhone(s.phone || '');
      setEmail(s.email || '');
      setAttendanceLockDays(s.attendanceLockDays || 7);
      setAbsentNotificationsEnabled(Boolean(s.absentNotificationsEnabled));
    } catch (err) {
      console.error('Failed to load school settings', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage('');

    try {
      await api.put('/settings/school', {
        name,
        address,
        phone,
        email,
        attendanceLockDays: Number(attendanceLockDays),
        absentNotificationsEnabled,
      });
      setMessage('School profile updated successfully!');
      refreshSchoolInfo();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to update settings');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadLogo = async (e) => {
    e.preventDefault();
    if (!logoFile) return;
    setUploadingLogo(true);
    setMessage('');
    try {
      const fd = new FormData();
      fd.append('logo', logoFile);
      await api.post('/settings/school/logo', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setLogoFile(null);
      setMessage('School logo uploaded and locked! Contact Super Admin if you ever need to replace it.');
      await loadSettings();
      refreshSchoolInfo();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to upload school logo');
    } finally {
      setUploadingLogo(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading settings...</div>;
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">School Profile &amp; Preferences</h2>
        <p className="text-xs text-slate-500">Appearance theme, school branding logo, attendance lock window, and notification rules</p>
      </div>

      <Card title="Appearance Theme" subtitle="Switch between Light and Dark mode across your workspace">
        <div className="flex gap-3">
          <Button size="sm" variant={theme === 'light' ? 'primary' : 'outline'} onClick={() => setTheme('light')}>
            ☀️ Light Mode
          </Button>
          <Button size="sm" variant={theme === 'dark' ? 'primary' : 'outline'} onClick={() => setTheme('dark')}>
            🌙 Dark Mode
          </Button>
        </div>
      </Card>

      <Card title="School Branding Logo" subtitle="Displayed across web & mobile app strictly for your school">
        <div className="flex flex-wrap items-center gap-4">
          <div className="w-20 h-20 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
            {school?.logo ? (
              <img src={school.logo} alt={school.name} className="w-full h-full object-contain" />
            ) : (
              <span className="text-xs text-slate-400">No Logo</span>
            )}
          </div>
          <div className="flex-1 space-y-2">
            {school?.logoLocked ? (
              <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-800">
                School logo is locked to prevent repeated changes. Ask Super Admin to unlock if an update is required.
              </div>
            ) : (
              <form onSubmit={handleUploadLogo} className="flex flex-wrap items-center gap-2">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    if (f && f.size > 1024 * 1024) {
                      alert('Logo image size must not exceed 1 MB');
                      e.target.value = '';
                      setLogoFile(null);
                      return;
                    }
                    setLogoFile(f);
                  }}
                  className="text-xs flex-1"
                />
                <Button size="sm" type="submit" loading={uploadingLogo} disabled={!logoFile}>
                  Upload &amp; Lock Logo
                </Button>
              </form>
            )}
          </div>
        </div>
      </Card>

      <Card>
        {message && (
          <div className="mb-4 p-3 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-medium">
            ✓ {message}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">School Name *</label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3.5 py-2.5 text-sm border rounded-lg" />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Campus Address</label>
            <textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3.5 py-2.5 text-sm border rounded-lg" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3.5 py-2.5 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contact Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2.5 text-sm border rounded-lg" />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Attendance Lock Window (Days)
              </label>
              <input
                type="number"
                min="1"
                max="90"
                value={attendanceLockDays}
                onChange={(e) => setAttendanceLockDays(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border rounded-lg"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                After this number of days, past attendance records cannot be edited by teachers.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="notifToggle"
                checked={absentNotificationsEnabled}
                onChange={(e) => setAbsentNotificationsEnabled(e.target.checked)}
                className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
              />
              <label htmlFor="notifToggle" className="text-xs font-medium text-slate-700">
                Send automated absent notifications to parents
              </label>
            </div>
          </div>

          <div className="pt-2">
            <Button size="md" loading={saving} type="submit">
              Save Profile Changes
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
