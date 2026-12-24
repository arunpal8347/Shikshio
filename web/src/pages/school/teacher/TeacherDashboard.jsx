import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../../services/api.js';
import { Card } from '../../../components/Card.jsx';

export function TeacherDashboard() {
  const [data, setData] = useState(null);
  const [slips, setSlips] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadDashboard() {
      try {
        const [resDash, resSlips] = await Promise.all([
          api.get('/dashboard'),
          api.get('/salary/my-slips').catch(() => ({ data: { data: [] } })),
        ]);
        setData(resDash.data.data);
        setSlips(resSlips.data.data || []);
      } catch (err) {
        console.error('Failed to load teacher dashboard', err);
      } finally {
        setLoading(false);
      }
    }
    loadDashboard();
  }, []);

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading teacher dashboard...</div>;
  }

  const { teacher, assignedClasses = [], todaySchedule = [], recentNotices = [] } = data || {};

  return (
    <div className="space-y-6">
      <div className="bg-primary-900 text-white p-6 rounded-2xl shadow-lg">
        <h2 className="text-2xl font-bold">{teacher?.name || 'Faculty Member'}</h2>
        <p className="text-xs text-primary-200 mt-1">
          Employee ID: {teacher?.employeeId || 'N/A'} • Assigned Sections: {assignedClasses.length}
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <Link to="/attendance" className="p-4 bg-white border border-slate-200 rounded-xl hover:shadow-md transition text-center">
          <div className="text-2xl mb-1">📝</div>
          <div className="font-semibold text-sm text-slate-800">Mark Attendance</div>
        </Link>
        <Link to="/homework" className="p-4 bg-white border border-slate-200 rounded-xl hover:shadow-md transition text-center">
          <div className="text-2xl mb-1">📚</div>
          <div className="font-semibold text-sm text-slate-800">Text &amp; MCQ HW</div>
        </Link>
        <Link to="/exams" className="p-4 bg-white border border-slate-200 rounded-xl hover:shadow-md transition text-center">
          <div className="text-2xl mb-1">🎓</div>
          <div className="font-semibold text-sm text-slate-800">Upload Marks</div>
        </Link>
        <Link to="/library" className="p-4 bg-white border border-slate-200 rounded-xl hover:shadow-md transition text-center">
          <div className="text-2xl mb-1">📖</div>
          <div className="font-semibold text-sm text-slate-800">Library</div>
        </Link>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <Card title="Today's Teaching Schedule" subtitle="Periods & rooms">
          {todaySchedule.length === 0 ? (
            <p className="text-xs text-slate-400 py-3 italic">No teaching periods today.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {todaySchedule.map((s, idx) => (
                <div key={idx} className="py-2.5 flex justify-between items-center">
                  <div>
                    <div className="font-semibold text-xs text-slate-900">{s.subjectId?.name}</div>
                    <div className="text-[11px] text-slate-500">
                      Class: {s.classId?.name} - {s.sectionId?.name} {s.roomNo ? `• ${s.roomNo}` : ''}
                    </div>
                  </div>
                  <div className="text-xs font-bold text-primary-700">
                    {s.startTime} - {s.endTime}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="School Notices" subtitle="Staff announcements">
          {recentNotices.length === 0 ? (
            <p className="text-xs text-slate-400 py-3 italic">No notices.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentNotices.map((n) => (
                <div key={n._id} className="py-2.5">
                  <div className="font-semibold text-xs text-slate-900">{n.title}</div>
                  <p className="text-xs text-slate-600 mt-0.5">{n.content}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card
        title="Recent Salary Slips"
        subtitle="Your monthly disbursement history"
        action={<Link to="/salary" className="text-xs text-primary-600 hover:underline font-medium">View All</Link>}
      >
        {slips.length === 0 ? (
          <p className="text-xs text-slate-400 py-3 italic">No salary records posted yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {slips.slice(0, 4).map((s) => (
              <div key={s._id} className="py-2.5 flex justify-between items-center text-xs">
                <div>
                  <span className="font-semibold text-slate-800">{s.month}/{s.year}</span>
                  <span className="text-slate-400 ml-2 uppercase">{s.mode?.replace('_', ' ')}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold text-slate-900">₹{(s.netAmount || 0).toLocaleString('en-IN')}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${s.status === 'paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                    {s.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
