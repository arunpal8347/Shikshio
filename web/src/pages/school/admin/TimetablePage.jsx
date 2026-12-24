import React, { useState, useEffect } from 'react';
import { api } from '../../../services/api.js';
import { Card, Button } from '../../../components/Card.jsx';
import { Modal, Table } from '../../../components/Modal.jsx';

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

export function TimetablePage() {
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [entries, setEntries] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState('');
  const [loading, setLoading] = useState(true);

  // Modal
  const [addModal, setAddModal] = useState(false);
  const [dayOfWeek, setDayOfWeek] = useState('monday');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('09:45');
  const [subjectId, setSubjectId] = useState('');
  const [teacherId, setTeacherId] = useState('');
  const [roomNo, setRoomNo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    async function loadMeta() {
      try {
        const [resCls, resSub, resTch] = await Promise.all([
          api.get('/academics/classes'),
          api.get('/academics/subjects'),
          api.get('/teachers'),
        ]);
        const clsList = resCls.data.data || [];
        setClasses(clsList);
        setSubjects(resSub.data.data || []);
        setTeachers(resTch.data.data.teachers || resTch.data.data || []);

        if (clsList.length > 0) {
          setSelectedClassId(clsList[0]._id);
        }
      } catch (err) {
        console.error('Failed to load timetable metadata', err);
      } finally {
        setLoading(false);
      }
    }
    loadMeta();
  }, []);

  const fetchTimetable = async () => {
    if (!selectedClassId) return;
    try {
      const res = await api.get(`/timetable?classId=${selectedClassId}`);
      setEntries(res.data.data || []);
    } catch (err) {
      console.error('Failed to load timetable', err);
    }
  };

  useEffect(() => {
    fetchTimetable();
  }, [selectedClassId]);

  const handleCreateEntry = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/timetable', {
        classId: selectedClassId,
        sectionId: selectedSectionId || classes.find(c => c._id === selectedClassId)?.sections?.[0]?._id || selectedClassId,
        subjectId,
        teacherId,
        dayOfWeek,
        startTime,
        endTime,
        roomNo,
      });
      setAddModal(false);
      fetchTimetable();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create timetable slot');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this period?')) return;
    try {
      await api.delete(`/timetable/${id}`);
      fetchTimetable();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete period');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Class Timetable Management</h2>
          <p className="text-xs text-slate-500">Configure daily period schedules, teachers, and room allocations</p>
        </div>
        <Button size="sm" onClick={() => setAddModal(true)}>+ Add Period Slot</Button>
      </div>

      <Card>
        <div className="flex items-center gap-4 mb-6 pb-4 border-b border-slate-100">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Select Class</label>
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="px-3 py-2 text-sm border rounded-lg bg-slate-50"
            >
              {classes.map((c) => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </select>
          </div>
        </div>

        <Table headers={['Day', 'Timing', 'Subject', 'Teacher', 'Room', 'Actions']}>
          {entries.map((item) => (
            <tr key={item._id} className="hover:bg-slate-50">
              <td className="px-4 py-3 font-semibold text-xs capitalize text-slate-800">{item.dayOfWeek}</td>
              <td className="px-4 py-3 font-mono text-xs text-primary-700 font-bold">{item.startTime} - {item.endTime}</td>
              <td className="px-4 py-3 font-medium text-xs text-slate-900">{item.subjectId?.name || 'Subject'}</td>
              <td className="px-4 py-3 text-xs text-slate-600">{item.teacherId?.name || 'Teacher'}</td>
              <td className="px-4 py-3 text-xs text-slate-500">{item.roomNo || '—'}</td>
              <td className="px-4 py-3 text-xs">
                <button onClick={() => handleDelete(item._id)} className="text-rose-600 hover:underline">
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      <Modal isOpen={addModal} onClose={() => setAddModal(false)} title="Add Timetable Slot">
        <form onSubmit={handleCreateEntry} className="space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Day of Week *</label>
              <select value={dayOfWeek} onChange={(e) => setDayOfWeek(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                {DAYS.map(d => (
                  <option key={d} value={d} className="capitalize">{d}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Start Time (HH:MM) *</label>
              <input type="text" required value={startTime} onChange={(e) => setStartTime(e.target.value)} placeholder="09:00" className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">End Time (HH:MM) *</label>
              <input type="text" required value={endTime} onChange={(e) => setEndTime(e.target.value)} placeholder="09:45" className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subject *</label>
              <select required value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                <option value="">Select Subject</option>
                {subjects.map(s => (
                  <option key={s._id} value={s._id}>{s.name} ({s.code})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Faculty Member *</label>
              <select required value={teacherId} onChange={(e) => setTeacherId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                <option value="">Select Teacher</option>
                {teachers.map(t => (
                  <option key={t._id} value={t._id}>{t.name} ({t.employeeId})</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Room / Hall (Optional)</label>
            <input type="text" value={roomNo} onChange={(e) => setRoomNo(e.target.value)} placeholder="Room 102" className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setAddModal(false)}>Cancel</Button>
            <Button size="sm" loading={submitting} type="submit">Save Period</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
