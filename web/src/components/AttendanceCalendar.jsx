import React, { useState, useEffect } from 'react';
import { api } from '../services/api.js';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const STATUS_BADGE = {
  present: { bg: 'bg-emerald-100 text-emerald-800 border-emerald-200', tag: 'P', label: 'Present' },
  absent: { bg: 'bg-rose-100 text-rose-800 border-rose-200', tag: 'A', label: 'Absent' },
  late: { bg: 'bg-amber-100 text-amber-800 border-amber-200', tag: 'L', label: 'Late' },
  half_day: { bg: 'bg-orange-100 text-orange-800 border-orange-200', tag: 'H', label: 'Half Day' },
  leave: { bg: 'bg-sky-100 text-sky-800 border-sky-200', tag: 'LV', label: 'Leave' },
};

function formatMonthInput(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function AttendanceCalendar({ studentId }) {
  const [month, setMonth] = useState(() => formatMonthInput(new Date()));
  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!studentId) return;
    let cancelled = false;
    setLoading(true);
    api
      .get(`/attendance/student/${studentId}`, { params: { month } })
      .then((res) => {
        if (cancelled) return;
        setRecords(res.data.data?.records || []);
        setSummary(res.data.data?.summary || null);
      })
      .catch(() => {
        if (!cancelled) {
          setRecords([]);
          setSummary(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [studentId, month]);

  const [yearNum, monthNum] = month.split('-').map(Number);
  const firstDay = new Date(yearNum, monthNum - 1, 1).getDay();
  const daysInMonth = new Date(yearNum, monthNum, 0).getDate();

  const shiftMonth = (delta) => {
    const dt = new Date(yearNum, monthNum - 1 + delta, 1);
    setMonth(formatMonthInput(dt));
  };

  const recordByDay = new Map();
  for (const r of records) {
    const dt = new Date(r.date);
    if (dt.getUTCFullYear() === yearNum && dt.getUTCMonth() + 1 === monthNum) {
      recordByDay.set(dt.getUTCDate(), r);
    }
  }

  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="px-2.5 py-1 text-xs font-semibold border rounded-lg hover:bg-slate-50"
          >
            ‹ Prev
          </button>
          <span className="text-sm font-bold text-slate-800 min-w-[130px] text-center">
            {MONTH_NAMES[monthNum - 1]} {yearNum}
          </span>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="px-2.5 py-1 text-xs font-semibold border rounded-lg hover:bg-slate-50"
          >
            Next ›
          </button>
        </div>
        {summary && (
          <div className="text-xs text-slate-500">
            Overall: <span className="font-bold text-slate-800">{summary.percentage ?? 0}%</span> ({summary.presentDays}/{summary.totalDays})
          </div>
        )}
      </div>

      {loading ? (
        <div className="py-10 text-center text-xs text-slate-400">Loading attendance calendar...</div>
      ) : (
        <div className="grid grid-cols-7 gap-1.5 text-center">
          {WEEKDAYS.map((w) => (
            <div key={w} className="text-[11px] font-bold text-slate-400 py-1">
              {w}
            </div>
          ))}
          {cells.map((day, idx) => {
            if (!day) return <div key={`empty-${idx}`} className="h-12" />;
            const rec = recordByDay.get(day);
            const meta = rec ? STATUS_BADGE[rec.status] : null;
            return (
              <div
                key={day}
                title={rec ? `${day} ${MONTH_NAMES[monthNum - 1]}: ${meta?.label || rec.status}` : `${day} ${MONTH_NAMES[monthNum - 1]}: Unmarked`}
                className={`h-12 rounded-lg border flex flex-col items-center justify-center text-xs ${
                  meta ? meta.bg : 'bg-slate-50 text-slate-400 border-slate-100'
                }`}
              >
                <span className="font-semibold text-[11px]">{day}</span>
                {meta && <span className="text-[10px] font-extrabold leading-none mt-0.5">{meta.tag}</span>}
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap gap-3 text-[11px] text-slate-500 pt-1">
        {Object.values(STATUS_BADGE).map((b) => (
          <span key={b.tag} className="inline-flex items-center gap-1">
            <span className={`px-1.5 py-0.5 rounded font-bold text-[10px] border ${b.bg}`}>{b.tag}</span>
            {b.label}
          </span>
        ))}
      </div>
    </div>
  );
}

