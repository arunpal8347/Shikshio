import React, { useState, useEffect } from 'react';
import { api } from '../../../services/api.js';
import { Card } from '../../../components/Card.jsx';
import { AttendanceCalendar } from '../../../components/AttendanceCalendar.jsx';

export function StudentAttendancePage() {
  const [children, setChildren] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [summary, setSummary] = useState(null);
  const [studentName, setStudentName] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const dashUrl = selectedId ? `/dashboard?studentId=${selectedId}` : '/dashboard';
        const res = await api.get(dashUrl);
        const d = res.data.data;
        if (d?.children) {
          setChildren(d.children);
          if (!selectedId && d.children[0]) setSelectedId(d.children[0].id);
          setSummary(d.activeChild?.attendance || null);
          setStudentName(d.activeChild?.student?.name || '');
        } else if (d?.student) {
          setSelectedId(d.student.id);
          setSummary(d.attendance || null);
          setStudentName(d.student.name || '');
        }
      } catch (err) {
        console.error('Failed to load attendance', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [selectedId]);

  if (loading) return <div className="p-8 text-center text-slate-500">Loading attendance...</div>;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Attendance Calendar</h2>
        <p className="text-xs text-slate-500">
          {studentName ? `${studentName} — ` : ''}Inspect daily attendance status across previous and current months
        </p>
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

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <div className="text-xs text-slate-500 font-semibold uppercase">Overall Percentage</div>
          <div className="text-3xl font-extrabold text-primary-800 mt-1">{summary?.percentage ?? 0}%</div>
        </Card>
        <Card>
          <div className="text-xs text-slate-500 font-semibold uppercase">Present Days</div>
          <div className="text-3xl font-extrabold text-emerald-700 mt-1">{summary?.present ?? 0}</div>
        </Card>
        <Card>
          <div className="text-xs text-slate-500 font-semibold uppercase">Total Marked Days</div>
          <div className="text-3xl font-extrabold text-slate-900 mt-1">{summary?.totalDays ?? 0}</div>
        </Card>
      </div>

      <Card title="Monthly Calendar View" subtitle="Use Prev / Next to browse past months">
        {selectedId ? (
          <AttendanceCalendar studentId={selectedId} />
        ) : (
          <p className="text-xs text-slate-400">No student selected.</p>
        )}
      </Card>
    </div>
  );
}
