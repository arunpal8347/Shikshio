import React, { useState, useEffect } from 'react';
import { api } from '../../../services/api.js';
import { useSubdomain } from '../../../context/SubdomainContext.jsx';
import { useTheme } from '../../../context/ThemeContext.jsx';
import { Card, Button } from '../../../components/Card.jsx';
import { env } from '../../../config/env.js';

const MAX_PHOTO_BYTES = 1 * 1024 * 1024; // 1 MB max

export function StudentProfilePage() {
  const { schoolInfo } = useSubdomain();
  const { theme, setTheme } = useTheme();
  const [children, setChildren] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [photoFile, setPhotoFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState('');

  const loadProfile = async (targetId = selectedId) => {
    try {
      const dashUrl = targetId ? `/dashboard?studentId=${targetId}` : '/dashboard';
      const res = await api.get(dashUrl);
      const d = res.data.data;
      if (d?.children) {
        setChildren(d.children);
        if (!targetId && d.children[0]) setSelectedId(d.children[0].id);
        setStudent(d.activeChild?.student || null);
      } else {
        setStudent(d?.student || null);
      }
    } catch (err) {
      console.error('Failed to load profile', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile(selectedId);
  }, [selectedId]);

  const remaining = Math.max(0, (student?.photoMaxChanges || 2) - (student?.photoUpdateCount || 0));

  const handleUploadPhoto = async (e) => {
    e.preventDefault();
    if (!photoFile || !student?.id) return;
    if (photoFile.size > MAX_PHOTO_BYTES) {
      alert('Photo size must be 1 MB or less to save cloud storage cost.');
      return;
    }

    setUploading(true);
    setMsg('');
    try {
      const fd = new FormData();
      fd.append('photo', photoFile);
      await api.post(`/students/${student.id}/photo`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setPhotoFile(null);
      setMsg('ID Card photo updated! Old photo automatically deleted.');
      await loadProfile(student.id);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to upload profile photo');
    } finally {
      setUploading(false);
    }
  };

  if (loading) return <div className="p-8 text-center text-slate-500">Loading profile & ID Card...</div>;

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Student Profile &amp; ID Card</h2>
          <p className="text-xs text-slate-500">Upload ID card photo (max 1 MB) and preview official school ID card</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => window.print()}>
          Print ID Card
        </Button>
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

      {student && (
        <div className="grid md:grid-cols-2 gap-6">
          <Card title="Official School ID Card" subtitle="Generated for your school">
            <div className="print-id-card border-2 border-primary-800 rounded-2xl overflow-hidden bg-white shadow-sm">
              <div className="bg-primary-900 text-white px-4 py-3 flex items-center gap-3">
                <img
                  src={schoolInfo?.logo || env.APP_LOGO}
                  alt={schoolInfo?.name || 'School'}
                  className="w-10 h-10 rounded-lg bg-white p-0.5 object-contain"
                />
                <div>
                  <h4 className="font-bold text-sm leading-tight">{schoolInfo?.name || 'School'}</h4>
                  <p className="text-[10px] text-primary-200 uppercase tracking-wider">Student Identity Card</p>
                </div>
              </div>
              <div className="p-4 flex gap-4 items-start">
                <div className="w-24 h-28 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center shrink-0">
                  {student.photoUrl ? (
                    <img src={student.photoUrl} alt={student.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-[11px] text-slate-400 text-center px-2">No Photo</span>
                  )}
                </div>
                <div className="text-xs space-y-1.5 flex-1">
                  <p className="font-bold text-base text-slate-900">{student.name}</p>
                  <p className="text-slate-600"><span className="font-semibold">Adm No:</span> {student.admissionNo}</p>
                  <p className="text-slate-600"><span className="font-semibold">Class:</span> {student.class} - {student.section}</p>
                  <p className="text-slate-600"><span className="font-semibold">Roll No:</span> {student.rollNo || 'N/A'}</p>
                </div>
              </div>
            </div>
          </Card>

          <Card title="Upload / Update Photo" subtitle={`Max 1 MB • ${remaining} upload(s) remaining`}>
            {msg && (
              <div className="mb-3 p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg text-xs">
                ✓ {msg}
              </div>
            )}
            {remaining <= 0 ? (
              <div className="p-3 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-xs">
                Photo upload limit reached ({student.photoMaxChanges || 2} updates used). Please ask your School Admin to unlock photo uploads if you need to change it again.
              </div>
            ) : (
              <form onSubmit={handleUploadPhoto} className="space-y-3">
                <p className="text-xs text-slate-600">
                  Choose a clear passport-style photo (JPEG, PNG, or WEBP, max 1 MB). Uploading a new photo automatically deletes the old one.
                </p>
                <input
                  type="file"
                  required
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    if (f && f.size > MAX_PHOTO_BYTES) {
                      alert('Image must be 1 MB or smaller!');
                      e.target.value = '';
                      setPhotoFile(null);
                      return;
                    }
                    setPhotoFile(f);
                  }}
                  className="w-full text-xs"
                />
                <Button size="sm" type="submit" loading={uploading} disabled={!photoFile}>
                  {student.photoUrl ? 'Replace ID Photo' : 'Upload ID Photo'}
                </Button>
              </form>
            )}
          </Card>
        </div>
      )}

      <Card title="Appearance Theme" subtitle="Switch between Light and Dark mode across your portal">
        <div className="flex gap-3">
          <Button size="sm" variant={theme === 'light' ? 'primary' : 'outline'} onClick={() => setTheme('light')}>
            ☀️ Light Mode
          </Button>
          <Button size="sm" variant={theme === 'dark' ? 'primary' : 'outline'} onClick={() => setTheme('dark')}>
            🌙 Dark Mode
          </Button>
        </div>
      </Card>
    </div>
  );
}
