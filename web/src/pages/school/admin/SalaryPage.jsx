import React, { useState, useEffect } from 'react';
import { api } from '../../../services/api.js';
import { useAuth } from '../../../context/AuthContext.jsx';
import { Card, Button } from '../../../components/Card.jsx';
import { Modal, Table } from '../../../components/Modal.jsx';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function SalaryPage() {
  const { user } = useAuth();
  const isTeacher = user?.role === 'teacher';

  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [records, setRecords] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [markModal, setMarkModal] = useState(false);
  const [teacherId, setTeacherId] = useState('');
  const [formMonth, setFormMonth] = useState(now.getMonth() + 1);
  const [formYear, setFormYear] = useState(now.getFullYear());
  const [baseAmount, setBaseAmount] = useState('');
  const [bonus, setBonus] = useState('0');
  const [deductions, setDeductions] = useState('0');
  const [status, setStatus] = useState('paid');
  const [mode, setMode] = useState('bank_transfer');
  const [reference, setReference] = useState('');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      if (isTeacher) {
        const res = await api.get('/salary/my-slips');
        setRecords(res.data.data || []);
      } else {
        const [resSal, resTeach] = await Promise.all([
          api.get(`/salary?month=${month}&year=${year}`),
          api.get('/teachers?limit=100'),
        ]);
        setRecords(resSal.data.data || []);
        const tData = resTeach.data?.data;
        setTeachers(Array.isArray(tData) ? tData : (tData?.teachers || []));
      }
    } catch (err) {
      console.error('Failed to load salary records', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [month, year, isTeacher]);

  const openMarkForTeacher = (t = null, existing = null) => {
    setTeacherId(t?._id || existing?.teacherId?._id || '');
    setFormMonth(existing?.month || month);
    setFormYear(existing?.year || year);
    setBaseAmount(existing ? String(existing.baseAmount) : '');
    setBonus(existing ? String(existing.bonus || 0) : '0');
    setDeductions(existing ? String(existing.deductions || 0) : '0');
    setStatus(existing?.status || 'paid');
    setMode(existing?.mode || 'bank_transfer');
    setReference(existing?.reference || '');
    setRemarks(existing?.remarks || '');
    setMarkModal(true);
  };

  const handleMarkSalary = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/salary/mark', {
        teacherId,
        month: Number(formMonth),
        year: Number(formYear),
        baseAmount: Number(baseAmount),
        bonus: Number(bonus) || 0,
        deductions: Number(deductions) || 0,
        status,
        mode,
        reference,
        remarks,
      });
      setMarkModal(false);
      await loadData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save salary');
    } finally {
      setSubmitting(false);
    }
  };

  const totalPaid = records
    .filter((r) => r.status === 'paid')
    .reduce((acc, r) => acc + (r.netAmount || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            {isTeacher ? 'My Salary Slips' : 'Teacher Payroll & Salary'}
          </h2>
          <p className="text-xs text-slate-500">
            {isTeacher
              ? 'Monthly salary disbursement records and deductions'
              : 'Mark, update, and audit monthly teacher salary payments'}
          </p>
        </div>
        {!isTeacher && (
          <Button size="sm" onClick={() => openMarkForTeacher()}>
            + Mark Teacher Salary
          </Button>
        )}
      </div>

      {!isTeacher && (
        <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="px-3 py-1.5 text-sm border rounded-lg"
            >
              {MONTH_NAMES.map((m, idx) => (
                <option key={m} value={idx + 1}>{m}</option>
              ))}
            </select>
            <input
              type="number"
              min="2020"
              max="2100"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="w-24 px-3 py-1.5 text-sm border rounded-lg"
            />
          </div>
          <div className="text-right">
            <p className="text-[11px] text-slate-500 uppercase font-semibold">Total Disbursed ({MONTH_NAMES[month - 1]} {year})</p>
            <p className="text-lg font-extrabold text-emerald-700">₹{totalPaid.toLocaleString('en-IN')}</p>
          </div>
        </div>
      )}

      <Card>
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading salary records...</div>
        ) : records.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {isTeacher ? 'No salary slips recorded yet.' : 'No salary entries for this month/year yet.'}
          </div>
        ) : (
          <Table
            headers={
              isTeacher
                ? ['Period', 'Base Salary', 'Bonus', 'Deductions', 'Net Salary', 'Mode', 'Status']
                : ['Teacher', 'Period', 'Base', 'Bonus / Ded.', 'Net Payable', 'Mode & Ref', 'Status', 'Action']
            }
          >
            {records.map((r) => (
              <tr key={r._id} className="hover:bg-slate-50">
                {!isTeacher && (
                  <td className="px-4 py-3 text-xs">
                    <div className="font-semibold text-slate-900">{r.teacherId?.name || 'Teacher'}</div>
                    <div className="text-[11px] text-slate-400">{r.teacherId?.employeeId || r.teacherId?.mobile}</div>
                  </td>
                )}
                <td className="px-4 py-3 text-xs font-medium text-slate-700">
                  {MONTH_NAMES[(r.month || 1) - 1]} {r.year}
                </td>
                <td className="px-4 py-3 text-xs text-slate-700">₹{(r.baseAmount || 0).toLocaleString('en-IN')}</td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  {isTeacher ? (
                    `₹${(r.bonus || 0).toLocaleString('en-IN')}`
                  ) : (
                    <span>+₹{r.bonus || 0} / -₹{r.deductions || 0}</span>
                  )}
                </td>
                {isTeacher && (
                  <td className="px-4 py-3 text-xs text-red-600">₹{(r.deductions || 0).toLocaleString('en-IN')}</td>
                )}
                <td className="px-4 py-3 text-xs font-bold text-slate-900">
                  ₹{(r.netAmount || 0).toLocaleString('en-IN')}
                </td>
                <td className="px-4 py-3 text-xs text-slate-500 uppercase">
                  {r.mode?.replace('_', ' ')}{r.reference ? ` (${r.reference})` : ''}
                </td>
                <td className="px-4 py-3 text-xs">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      r.status === 'paid' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {r.status}
                  </span>
                </td>
                {!isTeacher && (
                  <td className="px-4 py-3 text-xs">
                    <button
                      type="button"
                      onClick={() => openMarkForTeacher(null, r)}
                      className="text-primary-600 hover:underline font-semibold"
                    >
                      Edit
                    </button>
                  </td>
                )}
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {!isTeacher && teachers.length > 0 && (
        <Card title="Faculty Payroll Roster" subtitle={`Quick mark for ${MONTH_NAMES[month - 1]} ${year}`}>
          <div className="divide-y divide-slate-100">
            {teachers.map((t) => {
              const found = records.find((r) => (r.teacherId?._id || r.teacherId) === t._id);
              return (
                <div key={t._id} className="py-2.5 flex justify-between items-center text-xs">
                  <div>
                    <span className="font-semibold text-slate-900">{t.name}</span>
                    <span className="text-slate-400 ml-2">{t.employeeId || t.mobile}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    {found ? (
                      <span className={`px-2 py-0.5 rounded font-semibold ${found.status === 'paid' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                        {found.status.toUpperCase()} — ₹{found.netAmount}
                      </span>
                    ) : (
                      <span className="text-slate-400">Not marked</span>
                    )}
                    <button
                      type="button"
                      onClick={() => openMarkForTeacher(t, found || null)}
                      className="text-primary-600 hover:underline font-semibold"
                    >
                      {found ? 'Update' : 'Mark Salary'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <Modal isOpen={markModal} onClose={() => setMarkModal(false)} title="Mark / Update Teacher Salary">
        <form onSubmit={handleMarkSalary} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Teacher *</label>
            <select
              required
              value={teacherId}
              onChange={(e) => setTeacherId(e.target.value)}
              className="w-full px-3 py-2 text-sm border rounded-lg"
            >
              <option value="">Select Teacher</option>
              {teachers.map((t) => (
                <option key={t._id} value={t._id}>{t.name} ({t.employeeId || t.mobile})</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Month *</label>
              <select
                value={formMonth}
                onChange={(e) => setFormMonth(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border rounded-lg"
              >
                {MONTH_NAMES.map((m, idx) => (
                  <option key={m} value={idx + 1}>{m}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Year *</label>
              <input
                type="number"
                required
                value={formYear}
                onChange={(e) => setFormYear(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Base (₹) *</label>
              <input
                type="number"
                min="0"
                required
                value={baseAmount}
                onChange={(e) => setBaseAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Bonus (₹)</label>
              <input
                type="number"
                min="0"
                value={bonus}
                onChange={(e) => setBonus(e.target.value)}
                className="w-full px-3 py-2 text-sm border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Deductions (₹)</label>
              <input
                type="number"
                min="0"
                value={deductions}
                onChange={(e) => setDeductions(e.target.value)}
                className="w-full px-3 py-2 text-sm border rounded-lg"
              />
            </div>
          </div>

          <div className="p-2.5 bg-slate-50 rounded-lg text-xs flex justify-between items-center">
            <span className="text-slate-600 font-medium">Net Payable Salary:</span>
            <span className="font-bold text-slate-900">
              ₹{Math.max(0, (Number(baseAmount) || 0) + (Number(bonus) || 0) - (Number(deductions) || 0)).toLocaleString('en-IN')}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status *</label>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Mode *</label>
              <select value={mode} onChange={(e) => setMode(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                <option value="bank_transfer">Bank Transfer</option>
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="cheque">Cheque</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Transaction Reference / UTR</label>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="e.g. NEFT-98765"
              className="w-full px-3 py-2 text-sm border rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Remarks</label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional note"
              className="w-full px-3 py-2 text-sm border rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setMarkModal(false)}>Cancel</Button>
            <Button size="sm" loading={submitting} type="submit">Save Salary Record</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

