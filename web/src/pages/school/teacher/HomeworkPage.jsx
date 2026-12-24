import React, { useState, useEffect } from 'react';
import { api } from '../../../services/api.js';
import { useAuth } from '../../../context/AuthContext.jsx';
import { Card, Button } from '../../../components/Card.jsx';
import { Modal, Table } from '../../../components/Modal.jsx';

const EMPTY_QUESTION = () => ({
  questionText: '',
  options: ['', '', '', ''],
  correctIndex: 0,
  marks: 1,
});

export function HomeworkPage() {
  const { user } = useAuth();
  const canPost = user?.role === 'school_admin' || user?.role === 'teacher';
  const isStudent = user?.role === 'student';

  const [homework, setHomework] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [hwType, setHwType] = useState('text');
  const [classId, setClassId] = useState('');
  const [sectionId, setSectionId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState(new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10));
  const [questions, setQuestions] = useState([EMPTY_QUESTION()]);
  const [submitting, setSubmitting] = useState(false);

  const [attemptHw, setAttemptHw] = useState(null);
  const [textAnswer, setTextAnswer] = useState('');
  const [mcqAnswers, setMcqAnswers] = useState([]);

  const [subsHw, setSubsHw] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [subsLoading, setSubsLoading] = useState(false);

  const fetchData = async () => {
    try {
      const [resHw, resCls, resSec, resSub] = await Promise.all([
        api.get('/homework'),
        api.get('/academics/classes'),
        api.get('/academics/sections'),
        api.get('/academics/subjects'),
      ]);
      setHomework(resHw.data.data || []);
      setClasses(resCls.data.data || []);
      setSections(resSec.data.data || []);
      setSubjects(resSub.data.data || []);
    } catch (err) {
      console.error('Failed to load homework', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filteredSections = sections.filter((s) => (s.classId?._id || s.classId) === classId);
  const filteredSubjects = subjects.filter((s) => !s.classId || (s.classId?._id || s.classId) === classId);

  const updateQuestion = (qIdx, patch) => {
    setQuestions((prev) => prev.map((q, i) => (i === qIdx ? { ...q, ...patch } : q)));
  };

  const updateOption = (qIdx, optIdx, val) => {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === qIdx
          ? { ...q, options: q.options.map((o, j) => (j === optIdx ? val : o)) }
          : q
      )
    );
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        classId,
        sectionId,
        subjectId,
        type: hwType,
        title: title.trim(),
        description: description.trim(),
        dueDate,
      };
      if (hwType === 'mcq') {
        payload.questions = questions.map((q) => ({
          questionText: q.questionText.trim(),
          options: q.options.map((o) => o.trim()).filter(Boolean),
          correctIndex: Number(q.correctIndex) || 0,
          marks: Number(q.marks) || 1,
        }));
      }
      await api.post('/homework', payload);
      setModalOpen(false);
      setTitle('');
      setDescription('');
      setHwType('text');
      setQuestions([EMPTY_QUESTION()]);
      fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to post homework');
    } finally {
      setSubmitting(false);
    }
  };

  const openAttemptModal = (hw) => {
    setAttemptHw(hw);
    setTextAnswer(hw.mySubmission?.textAnswer || '');
    setMcqAnswers(
      hw.mySubmission?.answers?.length
        ? hw.mySubmission.answers
        : new Array(hw.questions?.length || 0).fill(0)
    );
  };

  const handleSubmitAttempt = async (e) => {
    e.preventDefault();
    if (!attemptHw) return;
    setSubmitting(true);
    try {
      await api.post(`/homework/${attemptHw._id}/submit`, {
        textAnswer: attemptHw.type === 'text' ? textAnswer.trim() : '',
        answers: attemptHw.type === 'mcq' ? mcqAnswers : [],
      });
      setAttemptHw(null);
      await fetchData();
    } catch (err) {
      alert(err.response?.data?.message || 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const openSubmissions = async (hw) => {
    setSubsHw(hw);
    setSubsLoading(true);
    try {
      const res = await api.get(`/homework/${hw._id}/submissions`);
      setSubmissions(res.data.data || []);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to load submissions');
    } finally {
      setSubsLoading(false);
    }
  };

  if (loading) return <div className="p-8 text-center text-slate-500">Loading homework...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Homework &amp; Online Quizzes</h2>
          <p className="text-xs text-slate-500">Text-based assignments and auto-graded MCQ tests (no image uploads)</p>
        </div>
        {canPost && (
          <Button size="sm" onClick={() => setModalOpen(true)}>+ Post Text / MCQ Homework</Button>
        )}
      </div>

      {homework.length === 0 ? (
        <Card><p className="text-xs text-slate-400 text-center py-6">No homework assignments posted yet.</p></Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {homework.map((hw) => {
            const sub = hw.mySubmission;
            return (
              <Card key={hw._id}>
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">{hw.title}</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        hw.type === 'mcq' ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-100 text-slate-700'
                      }`}>
                        {hw.type === 'mcq' ? `MCQ (${hw.questions?.length || 0} Qs)` : 'Text'}
                      </span>
                    </div>
                    <div className="text-[11px] text-primary-700 font-semibold mt-0.5">
                      {hw.subjectId?.name || 'Subject'} • {hw.classId?.name || 'Class'} - {hw.sectionId?.name || ''}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold shrink-0">
                    Due: {new Date(hw.dueDate).toLocaleDateString()}
                  </span>
                </div>

                <p className="text-xs text-slate-600 mt-3 whitespace-pre-line">{hw.description}</p>

                {sub && (
                  <div className="mt-3 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex justify-between items-center">
                    <span>
                      Submitted {new Date(sub.submittedAt).toLocaleDateString()}
                    </span>
                    {hw.type === 'mcq' && sub.totalMarks != null && (
                      <span className="font-bold">Score: {sub.score} / {sub.totalMarks}</span>
                    )}
                  </div>
                )}

                <div className="mt-3 pt-2 border-t border-slate-100 flex justify-between items-center text-[11px]">
                  <span className="text-slate-400">
                    {hw.teacherId?.name ? `Posted by ${hw.teacherId.name}` : 'Staff'}
                  </span>
                  <div className="flex gap-3">
                    {isStudent && (
                      <button
                        type="button"
                        onClick={() => openAttemptModal(hw)}
                        className="text-primary-600 hover:underline font-semibold"
                      >
                        {sub ? (hw.type === 'mcq' ? 'Review / Re-attempt' : 'Update Answer') : (hw.type === 'mcq' ? 'Attempt MCQ Quiz' : 'Submit Answer')}
                      </button>
                    )}
                    {canPost && (
                      <button
                        type="button"
                        onClick={() => openSubmissions(hw)}
                        className="text-indigo-600 hover:underline font-semibold"
                      >
                        View Submissions
                      </button>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Post Homework (Text / MCQ)" maxWidth="max-w-2xl">
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setHwType('text')}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold border ${hwType === 'text' ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-slate-600'}`}
            >
              Written Text Assignment
            </button>
            <button
              type="button"
              onClick={() => setHwType('mcq')}
              className={`flex-1 py-2 rounded-lg text-xs font-semibold border ${hwType === 'mcq' ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-slate-600'}`}
            >
              Auto-Graded MCQ Quiz
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Class *</label>
              <select required value={classId} onChange={(e) => { setClassId(e.target.value); setSectionId(''); }} className="w-full px-3 py-2 text-sm border rounded-lg">
                <option value="">Select Class</option>
                {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Section *</label>
              <select required value={sectionId} onChange={(e) => setSectionId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                <option value="">Select Section</option>
                {filteredSections.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subject *</label>
              <select required value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                <option value="">Select Subject</option>
                {filteredSubjects.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Due Date *</label>
              <input type="date" required value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Title *</label>
            <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Algebra Practice Quiz" className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Instructions *</label>
            <textarea rows={2} required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Text instructions for students..." className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>

          {hwType === 'mcq' && (
            <div className="space-y-3 border-t pt-3 max-h-80 overflow-y-auto pr-1">
              <div className="flex justify-between items-center">
                <span className="text-xs font-bold text-slate-700">MCQ Questions ({questions.length})</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setQuestions((prev) => [...prev, EMPTY_QUESTION()])}
                >
                  + Add Question
                </Button>
              </div>
              {questions.map((q, qIdx) => (
                <div key={qIdx} className="p-3 bg-slate-50 border rounded-xl space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-semibold text-slate-700">Question {qIdx + 1}</span>
                    {questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== qIdx))}
                        className="text-[11px] text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="Question prompt (text only)"
                    value={q.questionText}
                    onChange={(e) => updateQuestion(qIdx, { questionText: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border rounded-lg bg-white"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    {q.options.map((opt, optIdx) => (
                      <input
                        key={optIdx}
                        type="text"
                        required
                        placeholder={`Option ${optIdx + 1}`}
                        value={opt}
                        onChange={(e) => updateOption(qIdx, optIdx, e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs border rounded-lg bg-white"
                      />
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-0.5">Correct Option</label>
                      <select
                        value={q.correctIndex}
                        onChange={(e) => updateQuestion(qIdx, { correctIndex: Number(e.target.value) })}
                        className="w-full px-2 py-1 text-xs border rounded bg-white"
                      >
                        {q.options.map((_, optIdx) => (
                          <option key={optIdx} value={optIdx}>Option {optIdx + 1}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-0.5">Marks</label>
                      <input
                        type="number"
                        min="1"
                        value={q.marks}
                        onChange={(e) => updateQuestion(qIdx, { marks: Number(e.target.value) || 1 })}
                        className="w-full px-2 py-1 text-xs border rounded bg-white"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button size="sm" loading={submitting} type="submit">Post Homework</Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(attemptHw)}
        onClose={() => setAttemptHw(null)}
        title={attemptHw ? `${attemptHw.title} (${attemptHw.type === 'mcq' ? 'MCQ' : 'Text'})` : ''}
        maxWidth="max-w-2xl"
      >
        {attemptHw && (
          <form onSubmit={handleSubmitAttempt} className="space-y-4">
            <p className="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg">{attemptHw.description}</p>

            {attemptHw.type === 'text' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Your Written Answer *</label>
                <textarea
                  rows={6}
                  required
                  value={textAnswer}
                  onChange={(e) => setTextAnswer(e.target.value)}
                  placeholder="Type your text answer here..."
                  className="w-full px-3 py-2 text-sm border rounded-lg"
                />
              </div>
            ) : (
              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {(attemptHw.questions || []).map((q, qIdx) => (
                  <div key={qIdx} className="p-3 border rounded-xl space-y-2 bg-white">
                    <div className="flex justify-between text-xs font-semibold text-slate-900">
                      <span>Q{qIdx + 1}. {q.questionText}</span>
                      <span className="text-slate-400">{q.marks || 1} mark</span>
                    </div>
                    <div className="space-y-1.5">
                      {(q.options || []).map((opt, oIdx) => {
                        const isPicked = mcqAnswers[qIdx] === oIdx;
                        const isCorrect = attemptHw.mySubmission && q.correctIndex === oIdx;
                        return (
                          <label
                            key={oIdx}
                            className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer ${
                              isCorrect
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                                : isPicked
                                  ? 'bg-primary-50 border-primary-300'
                                  : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`q_${qIdx}`}
                              checked={isPicked}
                              onChange={() =>
                                setMcqAnswers((prev) => prev.map((a, idx) => (idx === qIdx ? oIdx : a)))
                              }
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" type="button" onClick={() => setAttemptHw(null)}>Cancel</Button>
              <Button size="sm" loading={submitting} type="submit">Submit Homework</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(subsHw)}
        onClose={() => setSubsHw(null)}
        title={`Submissions — ${subsHw?.title || ''}`}
        maxWidth="max-w-2xl"
      >
        {subsLoading ? (
          <div className="py-8 text-center text-xs text-slate-400">Loading submissions...</div>
        ) : submissions.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">No students have submitted yet.</div>
        ) : (
          <Table headers={['Student', 'Submitted At', subsHw?.type === 'mcq' ? 'MCQ Score' : 'Written Answer']}>
            {submissions.map((s) => (
              <tr key={s._id}>
                <td className="px-4 py-2 text-xs">
                  <div className="font-semibold text-slate-900">{s.studentId?.name || 'Student'}</div>
                  <div className="text-[11px] text-slate-400">{s.studentId?.admissionNo}</div>
                </td>
                <td className="px-4 py-2 text-xs text-slate-500">
                  {new Date(s.submittedAt).toLocaleString()}
                </td>
                <td className="px-4 py-2 text-xs">
                  {subsHw?.type === 'mcq' ? (
                    <span className="font-bold text-emerald-700">{s.score} / {s.totalMarks}</span>
                  ) : (
                    <p className="text-slate-700 max-w-xs whitespace-pre-line">{s.textAnswer}</p>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        )}
      </Modal>
    </div>
  );
}
