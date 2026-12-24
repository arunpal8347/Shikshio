import React, { useState, useEffect } from 'react';
import { api } from '../../../services/api.js';
import { Card, Button } from '../../../components/Card.jsx';
import { Modal, Table } from '../../../components/Modal.jsx';

export function AcademicsPage() {
  const [academicYears, setAcademicYears] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);

  // Modals
  const [yearModal, setYearModal] = useState(false);
  const [yearName, setYearName] = useState('2026-2027');
  const [yearStart, setYearStart] = useState('2026-04-01');
  const [yearEnd, setYearEnd] = useState('2027-03-31');

  const [classModal, setClassModal] = useState(false);
  const [className, setClassName] = useState('');
  const [classOrder, setClassOrder] = useState('1');

  const [sectionModal, setSectionModal] = useState(false);
  const [sectionName, setSectionName] = useState('A');
  const [sectionClassId, setSectionClassId] = useState('');

  const [subjectModal, setSubjectModal] = useState(false);
  const [subjectName, setSubjectName] = useState('');
  const [subjectCode, setSubjectCode] = useState('');

  const [assignModal, setAssignModal] = useState(null);
  const [assignTeacherId, setAssignTeacherId] = useState('');

  const [submitting, setSubmitting] = useState(false);

  const fetchAcademics = async () => {
    try {
      const [resYears, resClasses, resSections, resSubjects, resTeachers] = await Promise.all([
        api.get('/academics/years'),
        api.get('/academics/classes'),
        api.get('/academics/sections'),
        api.get('/academics/subjects'),
        api.get('/teachers?limit=100').catch(() => ({ data: { data: [] } })),
      ]);
      setAcademicYears(resYears.data.data || []);
      setClasses(resClasses.data.data || []);
      setSections(resSections.data.data || []);
      setSubjects(resSubjects.data.data || []);
      const tData = resTeachers.data?.data;
      setTeachers(Array.isArray(tData) ? tData : (tData?.teachers || []));
    } catch (err) {
      console.error('Failed to load academic records', err);
    }
  };

  useEffect(() => {
    fetchAcademics();
  }, []);

  const handleCreateYear = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/academics/years', {
        name: yearName,
        startDate: new Date(yearStart).toISOString(),
        endDate: new Date(yearEnd).toISOString(),
        isCurrent: academicYears.length === 0,
      });
      setYearModal(false);
      fetchAcademics();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create academic year');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateClass = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/academics/classes', { name: className, order: Number(classOrder) });
      setClassModal(false);
      setClassName('');
      fetchAcademics();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create class');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSection = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/academics/sections', { name: sectionName, classId: sectionClassId });
      setSectionModal(false);
      setSectionName('A');
      fetchAcademics();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create section');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSubject = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/academics/subjects', { name: subjectName, code: subjectCode.toUpperCase() });
      setSubjectModal(false);
      setSubjectName('');
      setSubjectCode('');
      fetchAcademics();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create subject');
    } finally {
      setSubmitting(false);
    }
  };

  const openAssignModal = (type, item) => {
    setAssignModal({ type, item });
    setAssignTeacherId(item.classTeacherId?._id || item.classTeacherId || '');
  };

  const handleAssignTeacher = async (e) => {
    e.preventDefault();
    if (!assignModal) return;
    setSubmitting(true);
    try {
      const endpoint = assignModal.type === 'class'
        ? `/academics/classes/${assignModal.item._id}/teacher`
        : `/academics/sections/${assignModal.item._id}/teacher`;
      await api.put(endpoint, { classTeacherId: assignTeacherId || null });
      setAssignModal(null);
      fetchAcademics();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to assign class teacher');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Academic Setup</h2>
          <p className="text-xs text-slate-500">Academic years, class grades, sections, and subject curricula</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setYearModal(true)}>+ Academic Year</Button>
          <Button variant="outline" size="sm" onClick={() => setClassModal(true)}>+ Class</Button>
          <Button variant="outline" size="sm" onClick={() => setSectionModal(true)}>+ Section</Button>
          <Button size="sm" onClick={() => setSubjectModal(true)}>+ Subject</Button>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <Card title="Academic Years" subtitle="Session calendar">
          <Table headers={['Session', 'Duration', 'Status']}>
            {academicYears.map((y) => (
              <tr key={y._id}>
                <td className="px-4 py-3 font-semibold text-slate-900 text-xs">{y.name}</td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  {new Date(y.startDate).toLocaleDateString()} - {new Date(y.endDate).toLocaleDateString()}
                </td>
                <td className="px-4 py-3 text-xs">
                  {y.isCurrent ? <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded font-bold text-[10px]">CURRENT</span> : '—'}
                </td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card title="Classes" subtitle="Standard grade levels & class teacher">
          <Table headers={['Class Name', 'Rank', 'Class Teacher', 'Action']}>
            {classes.map((c) => (
              <tr key={c._id}>
                <td className="px-4 py-3 font-semibold text-slate-900 text-xs">{c.name}</td>
                <td className="px-4 py-3 text-xs text-slate-500">{c.order ?? '—'}</td>
                <td className="px-4 py-3 text-xs">
                  {c.classTeacherId?.name ? (
                    <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded font-medium">{c.classTeacherId.name}</span>
                  ) : (
                    <span className="text-slate-400">Unassigned</span>
                  )}
                </td>
                <td className="px-4 py-3 text-xs">
                  <button
                    type="button"
                    onClick={() => openAssignModal('class', c)}
                    className="text-primary-600 hover:underline font-medium"
                  >
                    {c.classTeacherId ? 'Change' : 'Assign'}
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card title="Sections" subtitle="Class divisions (A, B, C) & section teacher">
          <Table headers={['Class', 'Section', 'Section Teacher', 'Action']}>
            {sections.map((s) => (
              <tr key={s._id}>
                <td className="px-4 py-3 font-semibold text-slate-900 text-xs">{s.classId?.name || 'Class'}</td>
                <td className="px-4 py-3 text-xs text-slate-600">{s.name}</td>
                <td className="px-4 py-3 text-xs">
                  {s.classTeacherId?.name ? (
                    <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded font-medium">{s.classTeacherId.name}</span>
                  ) : (
                    <span className="text-slate-400">Unassigned</span>
                  )}
                </td>
                <td className="px-4 py-3 text-xs">
                  <button
                    type="button"
                    onClick={() => openAssignModal('section', s)}
                    className="text-primary-600 hover:underline font-medium"
                  >
                    {s.classTeacherId ? 'Change' : 'Assign'}
                  </button>
                </td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card title="Curriculum Subjects" subtitle="Assigned to teachers and timetable">
          <Table headers={['Subject Name', 'Subject Code']}>
            {subjects.map((s) => (
              <tr key={s._id}>
                <td className="px-4 py-3 font-semibold text-slate-900 text-xs">{s.name}</td>
                <td className="px-4 py-3 font-mono text-xs text-primary-600 font-semibold">{s.code}</td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>

      {/* Year Modal */}
      <Modal isOpen={yearModal} onClose={() => setYearModal(false)} title="Add Academic Year">
        <form onSubmit={handleCreateYear} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Year Label *</label>
            <input type="text" required value={yearName} onChange={(e) => setYearName(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Start Date *</label>
              <input type="date" required value={yearStart} onChange={(e) => setYearStart(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">End Date *</label>
              <input type="date" required value={yearEnd} onChange={(e) => setYearEnd(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setYearModal(false)}>Cancel</Button>
            <Button size="sm" loading={submitting} type="submit">Create Year</Button>
          </div>
        </form>
      </Modal>

      {/* Class Modal */}
      <Modal isOpen={classModal} onClose={() => setClassModal(false)} title="Add New Class">
        <form onSubmit={handleCreateClass} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Class Name *</label>
            <input type="text" required value={className} onChange={(e) => setClassName(e.target.value)} placeholder="e.g. Grade 10" className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Display Order</label>
            <input type="number" value={classOrder} onChange={(e) => setClassOrder(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setClassModal(false)}>Cancel</Button>
            <Button size="sm" loading={submitting} type="submit">Create Class</Button>
          </div>
        </form>
      </Modal>

      {/* Section Modal */}
      <Modal isOpen={sectionModal} onClose={() => setSectionModal(false)} title="Add Class Section">
        <form onSubmit={handleCreateSection} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Class *</label>
            <select required value={sectionClassId} onChange={(e) => setSectionClassId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
              <option value="">Select Class</option>
              {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Section Name *</label>
            <input type="text" required value={sectionName} onChange={(e) => setSectionName(e.target.value)} placeholder="A" className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setSectionModal(false)}>Cancel</Button>
            <Button size="sm" loading={submitting} type="submit">Create Section</Button>
          </div>
        </form>
      </Modal>

      {/* Subject Modal */}
      <Modal isOpen={subjectModal} onClose={() => setSubjectModal(false)} title="Add New Subject">
        <form onSubmit={handleCreateSubject} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Subject Name *</label>
            <input type="text" required value={subjectName} onChange={(e) => setSubjectName(e.target.value)} placeholder="e.g. Mathematics" className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Subject Code *</label>
            <input type="text" required value={subjectCode} onChange={(e) => setSubjectCode(e.target.value)} placeholder="e.g. MATH10" className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setSubjectModal(false)}>Cancel</Button>
            <Button size="sm" loading={submitting} type="submit">Create Subject</Button>
          </div>
        </form>
      </Modal>

      {/* Assign Class/Section Teacher Modal */}
      <Modal
        isOpen={Boolean(assignModal)}
        onClose={() => setAssignModal(null)}
        title={`Assign Teacher — ${assignModal?.type === 'class' ? assignModal?.item?.name : `${assignModal?.item?.classId?.name || 'Class'} (${assignModal?.item?.name})`}`}
      >
        <form onSubmit={handleAssignTeacher} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Select Class Teacher</label>
            <select
              value={assignTeacherId}
              onChange={(e) => setAssignTeacherId(e.target.value)}
              className="w-full px-3 py-2 text-sm border rounded-lg"
            >
              <option value="">-- Unassign Teacher --</option>
              {teachers.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name} {t.employeeId ? `(${t.employeeId})` : ''}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500 mt-1">
              Assigning a teacher grants them class/section access for attendance, homework, and marks.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setAssignModal(null)}>Cancel</Button>
            <Button size="sm" loading={submitting} type="submit">Save Assignment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
