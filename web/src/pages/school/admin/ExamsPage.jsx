import React, { useState, useEffect } from 'react';
import { api } from '../../../services/api.js';
import { useAuth } from '../../../context/AuthContext.jsx';
import { Card, Button } from '../../../components/Card.jsx';
import { Modal, Table } from '../../../components/Modal.jsx';

export function ExamsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'school_admin';

  const [exams, setExams] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);

  const [examModal, setExamModal] = useState(false);
  const [name, setName] = useState('');
  const [classId, setClassId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [marksModalExam, setMarksModalExam] = useState(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [defaultMaxMarks, setDefaultMaxMarks] = useState(100);
  const [marksRows, setMarksRows] = useState([]);
  const [marksLoading, setMarksLoading] = useState(false);
  const [marksMessage, setMarksMessage] = useState('');

  const [reportModalExam, setReportModalExam] = useState(null);
  const [reportStudents, setReportStudents] = useState([]);
  const [reportStudentId, setReportStudentId] = useState('');
  const [reportData, setReportData] = useState(null);
  const [reportLoading, setReportLoading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [resExams, resCls, resSub] = await Promise.all([
        api.get('/exams'),
        api.get('/academics/classes'),
        api.get('/academics/subjects'),
      ]);
      setExams(resExams.data.data || []);
      setClasses(resCls.data.data || []);
      setSubjects(resSub.data.data || []);
    } catch (err) {
      console.error('Failed to load exams', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateExam = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/exams', {
        name,
        classId,
        startDate: new Date(startDate).toISOString(),
        endDate: new Date(endDate).toISOString(),
        description,
      });
      setExamModal(false);
      setName('');
      setClassId('');
      setStartDate('');
      setEndDate('');
      setDescription('');
      await loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create exam');
    } finally {
      setSubmitting(false);
    }
  };

  const openMarksEditor = async (exam) => {
    setMarksModalExam(exam);
    setMarksMessage('');
    const initialSubj = subjects[0]?._id || '';
    setSelectedSubjectId(initialSubj);
    if (initialSubj) {
      await loadMarksSheet(exam, initialSubj);
    } else {
      setMarksRows([]);
    }
  };

  const loadMarksSheet = async (exam, subjId) => {
    if (!exam || !subjId) {
      setMarksRows([]);
      return;
    }
    setMarksLoading(true);
    setMarksMessage('');
    try {
      const targetClassId = exam.classId?._id || exam.classId || '';
      const [resStu, resMarks] = await Promise.all([
        api.get(`/students?classId=${targetClassId}&limit=200`),
        api.get(`/exams/${exam._id}/marks?subjectId=${subjId}`),
      ]);
      const studentList = Array.isArray(resStu.data?.data) ? resStu.data.data : (resStu.data?.data?.students || []);
      const existingMarks = resMarks.data?.data || [];
      const markMap = new Map();
      for (const m of existingMarks) {
        const sid = m.studentId?._id || m.studentId;
        if (sid) markMap.set(sid.toString(), m);
      }

      const rows = studentList.map((stu) => {
        const ex = markMap.get(stu._id.toString());
        return {
          studentId: stu._id,
          name: stu.name,
          admissionNo: stu.admissionNo,
          rollNo: stu.rollNo,
          sectionName: stu.sectionId?.name || '',
          marksObtained: ex ? String(ex.marksObtained) : '',
          maxMarks: ex ? String(ex.maxMarks) : String(defaultMaxMarks),
          remarks: ex?.remarks || '',
          existingGrade: ex?.grade || null,
        };
      });
      setMarksRows(rows);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to load students/marks');
    } finally {
      setMarksLoading(false);
    }
  };

  const handleSubjectChange = (newSubjId) => {
    setSelectedSubjectId(newSubjId);
    loadMarksSheet(marksModalExam, newSubjId);
  };

  const updateRowField = (studentId, field, value) => {
    setMarksRows((prev) =>
      prev.map((row) => (row.studentId === studentId ? { ...row, [field]: value } : row))
    );
  };

  const handleSaveMarks = async (e) => {
    e.preventDefault();
    if (!marksModalExam || !selectedSubjectId) return;

    const filled = marksRows.filter((r) => r.marksObtained !== '' && !Number.isNaN(Number(r.marksObtained)));
    if (filled.length === 0) {
      alert('Enter marks for at least one student.');
      return;
    }

    for (const r of filled) {
      const obt = Number(r.marksObtained);
      const max = Number(r.maxMarks) || 100;
      if (obt < 0 || obt > max) {
        alert(`Invalid marks for ${r.name}: ${obt} cannot exceed Max Marks (${max}).`);
        return;
      }
    }

    setSubmitting(true);
    setMarksMessage('');
    try {
      await api.post('/exams/marks', {
        examId: marksModalExam._id,
        subjectId: selectedSubjectId,
        marks: filled.map((r) => ({
          studentId: r.studentId,
          marksObtained: Number(r.marksObtained),
          maxMarks: Number(r.maxMarks) || 100,
          remarks: r.remarks || '',
        })),
      });
      setMarksMessage(`Saved/updated marks for ${filled.length} student(s).`);
      await loadMarksSheet(marksModalExam, selectedSubjectId);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save marks');
    } finally {
      setSubmitting(false);
    }
  };

  const openReportCardViewer = async (exam) => {
    setReportModalExam(exam);
    setReportData(null);
    setReportStudentId('');
    try {
      const targetClassId = exam.classId?._id || exam.classId || '';
      const res = await api.get(`/students?classId=${targetClassId}&limit=200`);
      const list = Array.isArray(res.data?.data) ? res.data.data : (res.data?.data?.students || []);
      setReportStudents(list);
      if (list[0]) {
        setReportStudentId(list[0]._id);
        fetchReportCard(list[0]._id, exam._id);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to load class students');
    }
  };

  const fetchReportCard = async (studentId, examId) => {
    if (!studentId || !examId) return;
    setReportLoading(true);
    try {
      const res = await api.get(`/exams/report-card/${studentId}/${examId}`);
      setReportData(res.data.data);
    } catch (err) {
      setReportData(null);
      alert(err.response?.data?.message || 'Failed to load report card');
    } finally {
      setReportLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Examinations &amp; Grading</h2>
          <p className="text-xs text-slate-500">Schedule exams, upload or update marks, and inspect student report cards</p>
        </div>
        {isAdmin && <Button size="sm" onClick={() => setExamModal(true)}>+ Create Exam</Button>}
      </div>

      <Card>
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading examinations...</div>
        ) : exams.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">No examinations scheduled yet.</div>
        ) : (
          <Table headers={['Exam Title', 'Target Class', 'Duration', 'Description', 'Actions']}>
            {exams.map((exam) => (
              <tr key={exam._id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-semibold text-xs text-slate-900">{exam.name}</td>
                <td className="px-4 py-3 text-xs text-slate-600">{exam.classId?.name || 'All'}</td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  {new Date(exam.startDate).toLocaleDateString()} – {new Date(exam.endDate).toLocaleDateString()}
                </td>
                <td className="px-4 py-3 text-xs text-slate-400 max-w-xs truncate">{exam.description || '—'}</td>
                <td className="px-4 py-3 text-xs">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => openMarksEditor(exam)}
                      className="text-primary-600 hover:underline font-semibold"
                    >
                      Upload / Edit Marks
                    </button>
                    <button
                      type="button"
                      onClick={() => openReportCardViewer(exam)}
                      className="text-emerald-600 hover:underline font-semibold"
                    >
                      Report Card
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Modal isOpen={examModal} onClose={() => setExamModal(false)} title="Create New Examination">
        <form onSubmit={handleCreateExam} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Exam Title *</label>
            <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Mid-Term Examination 2026" className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Class *</label>
            <select required value={classId} onChange={(e) => setClassId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
              <option value="">Select Class</option>
              {classes.map((c) => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Start Date *</label>
              <input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">End Date *</label>
              <input type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Description / Guidelines</label>
            <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Exam instructions..." className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setExamModal(false)}>Cancel</Button>
            <Button size="sm" loading={submitting} type="submit">Schedule Exam</Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(marksModalExam)}
        onClose={() => setMarksModalExam(null)}
        title={`Marks Entry & Edit — ${marksModalExam?.name || ''} (${marksModalExam?.classId?.name || ''})`}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSaveMarks} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subject *</label>
              <select
                required
                value={selectedSubjectId}
                onChange={(e) => handleSubjectChange(e.target.value)}
                className="w-full px-3 py-2 text-sm border rounded-lg"
              >
                <option value="">Select Subject</option>
                {subjects.map((s) => (
                  <option key={s._id} value={s._id}>{s.name} ({s.code})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Default Max Marks</label>
              <input
                type="number"
                min="1"
                value={defaultMaxMarks}
                onChange={(e) => {
                  const val = e.target.value;
                  setDefaultMaxMarks(val);
                  setMarksRows((prev) => prev.map((r) => (r.marksObtained === '' ? { ...r, maxMarks: val } : r)));
                }}
                className="w-full px-3 py-2 text-sm border rounded-lg"
              />
            </div>
          </div>

          {marksMessage && (
            <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg text-xs">
              {marksMessage}
            </div>
          )}

          {marksLoading ? (
            <div className="py-8 text-center text-xs text-slate-400">Loading students and saved marks...</div>
          ) : marksRows.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              {subjects.length === 0 ? 'Create subjects in Academics first.' : 'No students enrolled in this class.'}
            </div>
          ) : (
            <div className="overflow-x-auto max-h-96 border rounded-xl">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 sticky top-0">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600">Student</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600">Marks Obtained</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600">Max Marks</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600">Grade</th>
                    <th className="px-3 py-2 text-left font-semibold text-slate-600">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {marksRows.map((row) => (
                    <tr key={row.studentId}>
                      <td className="px-3 py-2">
                        <p className="font-semibold text-slate-900">{row.name}</p>
                        <p className="text-[11px] text-slate-400">
                          {row.admissionNo}{row.sectionName ? ` • Sec ${row.sectionName}` : ''}
                        </p>
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          placeholder="—"
                          value={row.marksObtained}
                          onChange={(e) => updateRowField(row.studentId, 'marksObtained', e.target.value)}
                          className="w-24 px-2 py-1.5 border rounded text-xs"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="number"
                          min="1"
                          value={row.maxMarks}
                          onChange={(e) => updateRowField(row.studentId, 'maxMarks', e.target.value)}
                          className="w-20 px-2 py-1.5 border rounded text-xs"
                        />
                      </td>
                      <td className="px-3 py-2 font-bold text-indigo-700">
                        {row.existingGrade || '—'}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type="text"
                          placeholder="Optional note"
                          value={row.remarks}
                          onChange={(e) => updateRowField(row.studentId, 'remarks', e.target.value)}
                          className="w-full min-w-[120px] px-2 py-1.5 border rounded text-xs"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setMarksModalExam(null)}>Close</Button>
            <Button size="sm" loading={submitting} type="submit" disabled={marksRows.length === 0}>
              Save / Update Marks
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(reportModalExam)}
        onClose={() => setReportModalExam(null)}
        title={`Report Card — ${reportModalExam?.name || ''}`}
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <label className="text-xs font-medium text-slate-700">Student:</label>
            <select
              value={reportStudentId}
              onChange={(e) => {
                setReportStudentId(e.target.value);
                fetchReportCard(e.target.value, reportModalExam?._id);
              }}
              className="flex-1 px-3 py-2 text-sm border rounded-lg"
            >
              {reportStudents.map((s) => (
                <option key={s._id} value={s._id}>{s.name} ({s.admissionNo})</option>
              ))}
            </select>
            {reportData && (
              <Button variant="outline" size="sm" type="button" onClick={() => window.print()}>
                Print
              </Button>
            )}
          </div>

          {reportLoading ? (
            <div className="py-8 text-center text-xs text-slate-400">Loading report card...</div>
          ) : reportData ? (
            <div className="print-report-card border rounded-xl p-4 space-y-4 bg-slate-50">
              <div className="flex justify-between items-center border-b pb-3">
                <div>
                  <h4 className="font-bold text-slate-900">{reportData.student?.name}</h4>
                  <p className="text-xs text-slate-500">
                    Adm: {reportData.student?.admissionNo} • {reportData.student?.class} {reportData.student?.section}
                  </p>
                </div>
                <div className="text-right">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                    reportData.summary?.result === 'PASS'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-red-100 text-red-700'
                  }`}>
                    {reportData.summary?.result} ({reportData.summary?.percentage}%)
                  </span>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Total: {reportData.summary?.totalObtained} / {reportData.summary?.totalMax}
                  </p>
                </div>
              </div>

              {reportData.marks?.length > 0 ? (
                <Table headers={['Subject', 'Marks', 'Max', 'Grade', 'Remarks']}>
                  {reportData.marks.map((m) => (
                    <tr key={m._id}>
                      <td className="px-4 py-2 text-xs font-semibold text-slate-900">
                        {m.subjectId?.name} ({m.subjectId?.code})
                      </td>
                      <td className="px-4 py-2 text-xs font-bold text-slate-800">{m.marksObtained}</td>
                      <td className="px-4 py-2 text-xs text-slate-500">{m.maxMarks}</td>
                      <td className="px-4 py-2 text-xs font-bold text-indigo-700">{m.grade}</td>
                      <td className="px-4 py-2 text-xs text-slate-500">{m.remarks || '—'}</td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <p className="text-xs text-slate-400 text-center py-4">No marks entered for this student yet.</p>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-400 text-center py-6">Select a student to view report card.</p>
          )}
        </div>
      </Modal>
    </div>
  );
}
