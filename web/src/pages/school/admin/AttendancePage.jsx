import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../../services/api.js';
import { useAuth } from '../../../context/AuthContext.jsx';
import { Card, Button } from '../../../components/Card.jsx';
import { Modal, Table } from '../../../components/Modal.jsx';
import { AttendanceCalendar } from '../../../components/AttendanceCalendar.jsx';

const STATUS_OPTIONS = [
  { key: 'present', label: 'Present', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200', btn: 'bg-emerald-600 text-white' },
  { key: 'absent', label: 'Absent', badge: 'bg-rose-100 text-rose-800 border-rose-200', btn: 'bg-rose-600 text-white' },
  { key: 'late', label: 'Late', badge: 'bg-amber-100 text-amber-800 border-amber-200', btn: 'bg-amber-600 text-white' },
  { key: 'half_day', label: 'Half Day', badge: 'bg-orange-100 text-orange-800 border-orange-200', btn: 'bg-orange-600 text-white' },
  { key: 'leave', label: 'Leave', badge: 'bg-sky-100 text-sky-800 border-sky-200', btn: 'bg-sky-600 text-white' },
];

const STATUS_META = Object.fromEntries(STATUS_OPTIONS.map((o) => [o.key, o]));

function safeCsvCell(val) {
  const s = String(val ?? '');
  const sanitized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${sanitized.replace(/"/g, '""')}"`;
}

export function AttendancePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'school_admin';

  const [activeTab, setActiveTab] = useState('student'); // 'student' | 'defaulters' | 'staff'
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [students, setStudents] = useState([]);
  const [savedMap, setSavedMap] = useState({});
  const [attendanceMap, setAttendanceMap] = useState({});
  const [hasSavedRecord, setHasSavedRecord] = useState(false);
  const [isEditing, setIsEditing] = useState(true);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Defaulters state
  const [threshold, setThreshold] = useState(75);
  const [defaulters, setDefaulters] = useState([]);
  const [calendarStudent, setCalendarStudent] = useState(null);

  // Staff attendance state
  const [staffList, setStaffList] = useState([]);
  const [staffMap, setStaffMap] = useState({});
  const [staffDate, setStaffDate] = useState(new Date().toISOString().slice(0, 10));

  useEffect(() => {
    async function loadMeta() {
      try {
        const [resCls, resSec] = await Promise.all([
          api.get('/academics/classes'),
          api.get('/academics/sections'),
        ]);
        const clsList = resCls.data.data || [];
        const secList = resSec.data.data || [];
        setClasses(clsList);
        setSections(secList);
        if (clsList.length > 0) {
          setSelectedClassId(clsList[0]._id);
          const firstSec = secList.find((s) => (s.classId?._id || s.classId) === clsList[0]._id);
          if (firstSec) setSelectedSectionId(firstSec._id);
        }
      } catch (err) {
        console.error('Failed to load classes/sections', err);
      }
    }
    loadMeta();
  }, []);

  const filteredSections = sections.filter(
    (s) => (s.classId?._id || s.classId) === selectedClassId
  );

  const loadAttendanceSheet = useCallback(async () => {
    if (!selectedClassId || !selectedSectionId || !date) {
      setStudents([]);
      return;
    }
    setLoadingSheet(true);
    setErrorMsg('');
    try {
      const res = await api.get(`/attendance/class/${selectedClassId}/section/${selectedSectionId}/date/${date}`);
      const list = res.data.data?.students || [];
      setStudents(list);

      const alreadyMarked = list.some((s) => s.status && s.status !== 'unmarked');
      const nextSavedMap = {};
      const nextEditMap = {};
      for (const s of list) {
        const id = s.studentId;
        nextSavedMap[id] = s.status || 'unmarked';
        nextEditMap[id] = s.status && s.status !== 'unmarked' ? s.status : 'present';
      }
      setSavedMap(nextSavedMap);
      setAttendanceMap(nextEditMap);
      setHasSavedRecord(alreadyMarked);
      setIsEditing(!alreadyMarked);
    } catch (err) {
      console.error('Failed to load class attendance', err);
      setErrorMsg(err.response?.data?.message || 'Failed to load attendance sheet');
    } finally {
      setLoadingSheet(false);
    }
  }, [selectedClassId, selectedSectionId, date]);

  useEffect(() => {
    if (activeTab === 'student') {
      setMessage('');
      loadAttendanceSheet();
    }
  }, [activeTab, loadAttendanceSheet]);

  const loadDefaulters = useCallback(async () => {
    try {
      const res = await api.get('/attendance/defaulters', { params: { threshold } });
      setDefaulters(res.data.data || []);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to load defaulters');
    }
  }, [threshold]);

  const loadStaffAttendance = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const [resTch, resAtt] = await Promise.all([
        api.get('/teachers?limit=100'),
        api.get(`/attendance/staff/date/${staffDate}`),
      ]);
      const tList = Array.isArray(resTch.data.data) ? resTch.data.data : [];
      const records = resAtt.data.data || [];
      const recMap = new Map(records.map((r) => [r.teacherId?._id || r.teacherId, r.status]));
      const initStaff = {};
      for (const t of tList) {
        initStaff[t._id] = recMap.get(t._id) || 'present';
      }
      setStaffList(tList);
      setStaffMap(initStaff);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to load staff attendance');
    }
  }, [isAdmin, staffDate]);

  useEffect(() => {
    setMessage('');
    setErrorMsg('');
    if (activeTab === 'defaulters') loadDefaulters();
    if (activeTab === 'staff') loadStaffAttendance();
  }, [activeTab, loadDefaulters, loadStaffAttendance]);

  const handleEnterEdit = () => {
    setErrorMsg('');
    setMessage('');
    const editCopy = {};
    for (const s of students) {
      const cur = savedMap[s.studentId];
      editCopy[s.studentId] = cur && cur !== 'unmarked' ? cur : 'present';
    }
    setAttendanceMap(editCopy);
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setErrorMsg('');
    setAttendanceMap({ ...savedMap });
    setIsEditing(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage('');
    setErrorMsg('');

    try {
      const records = students.map((s) => ({
        studentId: s.studentId,
        status: attendanceMap[s.studentId] || 'present',
      }));

      await api.post('/attendance/mark', {
        classId: selectedClassId,
        sectionId: selectedSectionId,
        date,
        records,
      });

      await loadAttendanceSheet();
      setMessage('Attendance successfully recorded.');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to submit attendance');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitStaff = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage('');
    setErrorMsg('');
    try {
      const records = staffList.map((t) => ({
        teacherId: t._id,
        status: staffMap[t._id] || 'present',
      }));
      await api.post('/attendance/staff', { date: staffDate, records });
      setMessage('Staff attendance saved successfully.');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Failed to save staff attendance');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExportDefaultersCsv = () => {
    const headers = ['Name', 'Admission No', 'Roll No', 'Present Days', 'Total Days', 'Attendance %'];
    const rows = defaulters.map((d) => [
      safeCsvCell(d.name),
      safeCsvCell(d.admissionNo),
      safeCsvCell(d.rollNo || ''),
      safeCsvCell(d.presentDays),
      safeCsvCell(d.totalDays),
      safeCsvCell(`${d.percentage}%`),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance_defaulters_below_${threshold}pct.csv`;
    a.click();
    setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  };

  const summaryCounts = students.reduce((acc, s) => {
    const st = (isEditing ? attendanceMap[s.studentId] : savedMap[s.studentId]) || 'unmarked';
    acc[st] = (acc[st] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Attendance Management</h2>
          <p className="text-xs text-slate-500">Daily student marking, defaulters report (&lt;75%) &amp; staff attendance</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={activeTab === 'student' ? 'primary' : 'outline'} onClick={() => setActiveTab('student')}>
            📅 Student Attendance
          </Button>
          <Button size="sm" variant={activeTab === 'defaulters' ? 'primary' : 'outline'} onClick={() => setActiveTab('defaulters')}>
            ⚠️ Defaulters (&lt;{threshold}%)
          </Button>
          {isAdmin && (
            <Button size="sm" variant={activeTab === 'staff' ? 'primary' : 'outline'} onClick={() => setActiveTab('staff')}>
              🧑‍🏫 Staff Attendance
            </Button>
          )}
        </div>
      </div>

      {message && (
        <div className="p-3 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-medium">
          ✓ {message}
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-rose-50 text-rose-800 border border-rose-200 rounded-lg text-xs font-medium">
          ✕ {errorMsg}
        </div>
      )}

      {activeTab === 'student' && (
        <Card>
          <div className="flex flex-wrap items-end justify-between gap-4 mb-6 pb-4 border-b border-slate-100">
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Class</label>
                <select
                  value={selectedClassId}
                  onChange={(e) => {
                    const cid = e.target.value;
                    setSelectedClassId(cid);
                    const firstSec = sections.find((s) => (s.classId?._id || s.classId) === cid);
                    setSelectedSectionId(firstSec ? firstSec._id : '');
                  }}
                  className="px-3 py-2 text-sm border rounded-lg bg-slate-50"
                >
                  {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Section</label>
                <select
                  value={selectedSectionId}
                  onChange={(e) => setSelectedSectionId(e.target.value)}
                  className="px-3 py-2 text-sm border rounded-lg bg-slate-50"
                >
                  <option value="">Select Section</option>
                  {filteredSections.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Attendance Date</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="px-3 py-2 text-sm border rounded-lg bg-slate-50"
                />
              </div>
            </div>

            {hasSavedRecord && !isEditing && (
              <div className="flex items-center gap-3">
                <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
                  ✓ Marked ({date})
                </span>
                <Button size="sm" variant="secondary" type="button" onClick={handleEnterEdit}>
                  Edit Attendance
                </Button>
              </div>
            )}
          </div>

          {hasSavedRecord && !isEditing && students.length > 0 && (
            <div className="mb-4 p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700">Saved Attendance Summary ({date}):</span>
              <div className="flex flex-wrap gap-3 font-medium">
                <span className="text-emerald-700">Present: {summaryCounts.present || 0}</span>
                <span className="text-rose-700">Absent: {summaryCounts.absent || 0}</span>
                <span className="text-amber-700">Late: {summaryCounts.late || 0}</span>
                <span className="text-orange-700">Half Day: {summaryCounts.half_day || 0}</span>
                <span className="text-sky-700">Leave: {summaryCounts.leave || 0}</span>
              </div>
            </div>
          )}

          {loadingSheet ? (
            <div className="py-8 text-center text-xs text-slate-500">Loading attendance sheet...</div>
          ) : (
            <form onSubmit={handleSubmit}>
              <Table headers={['Student Name', 'Admission No', 'Roll No', 'Attendance Status', 'History']}>
                {students.map((s) => {
                  const sid = s.studentId;
                  const currentStatus = isEditing ? attendanceMap[sid] || 'present' : savedMap[sid] || 'unmarked';
                  const meta = STATUS_META[currentStatus];

                  return (
                    <tr key={sid} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-semibold text-slate-900 text-xs">{s.name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">{s.admissionNo}</td>
                      <td className="px-4 py-3 text-xs text-slate-600">{s.rollNo || 'N/A'}</td>
                      <td className="px-4 py-3 text-xs">
                        {!isEditing && hasSavedRecord ? (
                          <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${meta ? meta.badge : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                            {meta ? meta.label : 'Unmarked'}
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {STATUS_OPTIONS.map((opt) => (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() => setAttendanceMap((prev) => ({ ...prev, [sid]: opt.key }))}
                                className={`px-2.5 py-1 text-xs font-semibold rounded transition ${
                                  currentStatus === opt.key ? opt.btn : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <button
                          type="button"
                          onClick={() => setCalendarStudent({ id: sid, name: s.name })}
                          className="text-primary-600 hover:underline font-medium"
                        >
                          Calendar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </Table>

              {students.length === 0 && (
                <div className="py-8 text-center text-xs text-slate-400">No active students found in this class/section.</div>
              )}

              {students.length > 0 && (
                <div className="pt-4 flex justify-end gap-3">
                  {!isEditing && hasSavedRecord ? (
                    <Button size="md" variant="secondary" type="button" onClick={handleEnterEdit}>
                      Edit Attendance
                    </Button>
                  ) : (
                    <>
                      {hasSavedRecord && (
                        <Button size="md" variant="secondary" type="button" onClick={handleCancelEdit}>
                          Cancel
                        </Button>
                      )}
                      <Button size="md" loading={submitting} type="submit">
                        {hasSavedRecord ? 'Update Attendance' : 'Save & Submit Attendance'}
                      </Button>
                    </>
                  )}
                </div>
              )}
            </form>
          )}
        </Card>
      )}

      {activeTab === 'defaulters' && (
        <Card title="Attendance Defaulters" subtitle="Active students below threshold (with 5+ marked days)">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-medium text-slate-700">Threshold (%):</span>
              <input
                type="number"
                min="1"
                max="100"
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value) || 75)}
                className="w-20 px-2.5 py-1.5 border rounded-lg"
              />
            </div>
            <Button size="sm" variant="outline" onClick={handleExportDefaultersCsv} disabled={defaulters.length === 0}>
              📥 Export CSV
            </Button>
          </div>
          <Table headers={['Student', 'Admission No', 'Present / Total', 'Percentage']}>
            {defaulters.map((d) => (
              <tr key={d.studentId}>
                <td className="px-4 py-3 text-xs font-semibold text-slate-900">{d.name}</td>
                <td className="px-4 py-3 text-xs font-mono text-slate-500">{d.admissionNo}</td>
                <td className="px-4 py-3 text-xs text-slate-600">{d.presentDays} / {d.totalDays}</td>
                <td className="px-4 py-3 text-xs font-bold text-rose-600">{d.percentage}%</td>
              </tr>
            ))}
          </Table>
          {defaulters.length === 0 && (
            <div className="py-6 text-center text-xs text-slate-400">No attendance defaulters found under {threshold}%.</div>
          )}
        </Card>
      )}

      {activeTab === 'staff' && isAdmin && (
        <Card title="Staff & Faculty Attendance" subtitle="Mark daily attendance for active teachers">
          <div className="mb-4 flex items-center gap-3">
            <label className="text-xs font-medium text-slate-700">Date:</label>
            <input
              type="date"
              value={staffDate}
              onChange={(e) => setStaffDate(e.target.value)}
              className="px-3 py-1.5 text-sm border rounded-lg bg-slate-50"
            />
          </div>
          <form onSubmit={handleSubmitStaff}>
            <Table headers={['Teacher Name', 'Employee ID', 'Status']}>
              {staffList.map((t) => {
                const cur = staffMap[t._id] || 'present';
                return (
                  <tr key={t._id}>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-900">{t.name}</td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-500">{t.employeeId || 'N/A'}</td>
                    <td className="px-4 py-3 text-xs">
                      <div className="flex flex-wrap gap-2">
                        {STATUS_OPTIONS.map((opt) => (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => setStaffMap((prev) => ({ ...prev, [t._id]: opt.key }))}
                            className={`px-2.5 py-1 text-xs font-semibold rounded transition ${
                              cur === opt.key ? opt.btn : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </Table>
            {staffList.length > 0 && (
              <div className="pt-4 flex justify-end">
                <Button size="md" loading={submitting} type="submit">Save Staff Attendance</Button>
              </div>
            )}
          </form>
        </Card>
      )}

      <Modal
        isOpen={Boolean(calendarStudent)}
        onClose={() => setCalendarStudent(null)}
        title={`Attendance Calendar — ${calendarStudent?.name || ''}`}
        maxWidth="max-w-xl"
      >
        {calendarStudent && <AttendanceCalendar studentId={calendarStudent.id} />}
      </Modal>
    </div>
  );
}
