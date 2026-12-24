import React, { useState, useEffect } from 'react';
import { api } from '../../../services/api.js';
import { Card, Button } from '../../../components/Card.jsx';
import { Table } from '../../../components/Modal.jsx';

export function StudentResultsPage() {
  const [children, setChildren] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [student, setStudent] = useState(null);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const dashUrl = selectedId ? `/dashboard?studentId=${selectedId}` : '/dashboard';
        const dashRes = await api.get(dashUrl);
        const d = dashRes.data.data;

        let activeId = selectedId;
        if (d?.children) {
          setChildren(d.children);
          activeId = d.activeChild?.student?.id || selectedId || d.children[0]?.id || '';
          if (!selectedId && activeId) setSelectedId(activeId);
        } else if (d?.student) {
          activeId = d.student.id;
          if (!selectedId && activeId) setSelectedId(activeId);
        }

        if (activeId) {
          const res = await api.get(`/exams/student/${activeId}/results`);
          setStudent(res.data.data?.student || null);
          setResults(res.data.data?.results || []);
        }
      } catch (err) {
        console.error('Failed to load results', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [selectedId]);

  if (loading) return <div className="p-8 text-center text-slate-500">Loading exam results...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Exam Results &amp; Report Cards</h2>
          <p className="text-xs text-slate-500">
            {student ? `${student.name} (${student.admissionNo})` : 'Published subject-wise marks and overall percentages'}
          </p>
        </div>
        {results.length > 0 && (
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            Print Report Cards
          </Button>
        )}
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

      {results.length === 0 ? (
        <Card>
          <p className="text-xs text-slate-400 text-center py-8">No exam marks published yet.</p>
        </Card>
      ) : (
        <div className="space-y-6">
          {results.map((r) => (
            <Card
              key={r.exam?._id}
              title={r.exam?.name || 'Examination'}
              subtitle={`Total: ${r.totalObtained} / ${r.totalMax} • Percentage: ${r.percentage}%`}
              action={
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold ${
                    r.result === 'PASS' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {r.result} ({r.percentage}%)
                </span>
              }
            >
              <Table headers={['Subject', 'Marks Obtained', 'Max Marks', 'Grade', 'Remarks']}>
                {(r.subjects || []).map((sub) => (
                  <tr key={sub._id}>
                    <td className="px-4 py-2.5 text-xs font-semibold text-slate-900">
                      {sub.subjectId?.name} {sub.subjectId?.code ? `(${sub.subjectId.code})` : ''}
                    </td>
                    <td className="px-4 py-2.5 text-xs font-bold text-slate-800">{sub.marksObtained}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-500">{sub.maxMarks}</td>
                    <td className="px-4 py-2.5 text-xs font-bold text-indigo-700">{sub.grade}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-500">{sub.remarks || '—'}</td>
                  </tr>
                ))}
              </Table>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
