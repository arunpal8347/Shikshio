import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../../services/api.js';
import { useAuth } from '../../../context/AuthContext.jsx';
import { downloadReceiptPdf, viewReceiptPdf } from '../../../utils/downloadReceipt.js';
import { Card, Button } from '../../../components/Card.jsx';
import { Modal, Table } from '../../../components/Modal.jsx';

export function FeesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'school_admin';

  const [feeHeads, setFeeHeads] = useState([]);
  const [feeStructures, setFeeStructures] = useState([]);
  const [discounts, setDiscounts] = useState([]);
  const [reports, setReports] = useState(null);
  const [classes, setClasses] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [receiptSearch, setReceiptSearch] = useState('');
  const [lastReceipt, setLastReceipt] = useState(null);

  // Modals
  const [headModal, setHeadModal] = useState(false);
  const [structureModal, setStructureModal] = useState(false);
  const [discountModal, setDiscountModal] = useState(false);
  const [paymentModal, setPaymentModal] = useState(false);

  // New Head fields
  const [headName, setHeadName] = useState('');
  const [headType, setHeadType] = useState('tuition');
  const [headSubmitting, setHeadSubmitting] = useState(false);

  // New Structure fields
  const [structClassId, setStructClassId] = useState('');
  const [structHeadId, setStructHeadId] = useState('');
  const [structAmount, setStructAmount] = useState('');
  const [structTerm, setStructTerm] = useState('monthly');
  const [structDueDate, setStructDueDate] = useState(new Date().toISOString().slice(0, 10));
  const [structSubmitting, setStructSubmitting] = useState(false);

  // Discount fields
  const [discName, setDiscName] = useState('');
  const [discType, setDiscType] = useState('fixed');
  const [discValue, setDiscValue] = useState('');
  const [discReason, setDiscReason] = useState('');
  const [discSubmitting, setDiscSubmitting] = useState(false);

  // Shared Searchable Student Picker (for Record Payment & Grant Discount)
  const [studentQuery, setStudentQuery] = useState('');
  const [studentResults, setStudentResults] = useState([]);
  const [searchingStudents, setSearchingStudents] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);

  // Offline Payment fields
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('cash');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');
  const [paySubmitting, setPaySubmitting] = useState(false);

  const fetchFeeData = useCallback(async () => {
    try {
      const [resHeads, resStructs, resCls, resRcpts, resDisc, resRep] = await Promise.all([
        api.get('/fees/heads'),
        api.get('/fees/structures'),
        api.get('/academics/classes'),
        api.get('/fees/receipts', { params: { limit: 25, search: receiptSearch || undefined } }),
        api.get('/fees/discounts'),
        api.get('/fees/reports'),
      ]);
      const heads = resHeads.data.data || [];
      setFeeHeads(heads);
      if (heads.length > 0 && !structHeadId) setStructHeadId(heads[0]._id);
      setFeeStructures(resStructs.data.data || []);
      setClasses(resCls.data.data || []);
      setReceipts(Array.isArray(resRcpts.data.data) ? resRcpts.data.data : []);
      setDiscounts(resDisc.data.data || []);
      setReports(resRep.data.data || null);
    } catch (err) {
      console.error('Failed to load fee configuration', err);
    }
  }, [receiptSearch, structHeadId]);

  useEffect(() => {
    fetchFeeData();
  }, [fetchFeeData]);

  useEffect(() => {
    if (!paymentModal && !discountModal) return;
    const timer = setTimeout(async () => {
      setSearchingStudents(true);
      try {
        const res = await api.get('/students', {
          params: { limit: 20, search: studentQuery.trim() || undefined },
        });
        const list = Array.isArray(res.data.data) ? res.data.data : res.data.data?.students || [];
        setStudentResults(list);
      } catch (err) {
        console.error('Failed to search students', err);
      } finally {
        setSearchingStudents(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [paymentModal, discountModal, studentQuery]);

  const handleCreateHead = async (e) => {
    e.preventDefault();
    setHeadSubmitting(true);
    try {
      await api.post('/fees/heads', { name: headName, type: headType });
      setHeadModal(false);
      setHeadName('');
      fetchFeeData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create fee head');
    } finally {
      setHeadSubmitting(false);
    }
  };

  const handleCreateStructure = async (e) => {
    e.preventDefault();
    setStructSubmitting(true);
    try {
      await api.post('/fees/structures', {
        classId: structClassId,
        feeHeadId: structHeadId || feeHeads[0]?._id,
        amount: Number(structAmount),
        term: structTerm,
        dueDate: structDueDate,
      });
      setStructureModal(false);
      setStructAmount('');
      fetchFeeData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to create structure');
    } finally {
      setStructSubmitting(false);
    }
  };

  const resetPicker = () => {
    setSelectedStudent(null);
    setStudentQuery('');
  };

  const handleGrantDiscount = async (e) => {
    e.preventDefault();
    if (!selectedStudent?._id) {
      alert('Please select a student first');
      return;
    }
    setDiscSubmitting(true);
    try {
      await api.post('/fees/discounts', {
        studentId: selectedStudent._id,
        name: discName,
        type: discType,
        value: Number(discValue),
        reason: discReason,
      });
      setDiscountModal(false);
      setDiscName('');
      setDiscValue('');
      setDiscReason('');
      resetPicker();
      fetchFeeData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to grant discount');
    } finally {
      setDiscSubmitting(false);
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!selectedStudent?._id) {
      alert('Please search and select a student first');
      return;
    }
    setPaySubmitting(true);
    try {
      const res = await api.post('/fees/pay/offline', {
        studentId: selectedStudent._id,
        amount: Number(payAmount),
        mode: payMode,
        reference: payRef,
        notes: payNotes,
      });
      const receipt = res.data.data.receipt;
      setLastReceipt(receipt);
      setPaymentModal(false);
      resetPicker();
      setPayAmount('');
      setPayRef('');
      setPayNotes('');
      fetchFeeData();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to record payment');
    } finally {
      setPaySubmitting(false);
    }
  };

  const handleDownload = (receiptId, receiptNo) => {
    downloadReceiptPdf(receiptId, receiptNo).catch(() => alert('Failed to download receipt PDF'));
  };

  const handleView = (receiptId) => {
    viewReceiptPdf(receiptId).catch(() => alert('Failed to open receipt PDF'));
  };

  const renderStudentPicker = () => (
    <div>
      <label className="block text-xs font-medium text-slate-700 mb-1">Find Student *</label>
      {selectedStudent ? (
        <div className="flex items-center justify-between p-2.5 bg-primary-50 border border-primary-200 rounded-lg text-xs">
          <div>
            <div className="font-bold text-primary-900">{selectedStudent.name}</div>
            <div className="text-primary-700">
              Adm: {selectedStudent.admissionNo} • {selectedStudent.classId?.name || 'Class'} {selectedStudent.sectionId?.name || ''} • {selectedStudent.mobile}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedStudent(null)}
            className="px-2 py-1 text-[11px] font-semibold text-primary-700 hover:bg-primary-100 rounded"
          >
            Change
          </button>
        </div>
      ) : (
        <div className="space-y-1.5">
          <input
            type="text"
            value={studentQuery}
            onChange={(e) => setStudentQuery(e.target.value)}
            placeholder="Type student name, admission no, or mobile..."
            className="w-full px-3 py-2 text-sm border rounded-lg"
            autoFocus
          />
          <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 bg-white">
            {searchingStudents ? (
              <div className="p-2.5 text-xs text-slate-400 text-center">Searching students...</div>
            ) : studentResults.length === 0 ? (
              <div className="p-2.5 text-xs text-slate-400 text-center">No matching active students found</div>
            ) : (
              studentResults.map((st) => (
                <button
                  key={st._id}
                  type="button"
                  onClick={() => setSelectedStudent(st)}
                  className="w-full text-left px-3 py-2 hover:bg-slate-50 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{st.name}</div>
                    <div className="text-[11px] text-slate-500">
                      Adm: {st.admissionNo} • {st.classId?.name || 'Class'} {st.sectionId?.name || ''}
                    </div>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">{st.mobile}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Fees &amp; Collections</h2>
          <p className="text-xs text-slate-500">Fee heads, class structures, discounts, collection reports &amp; 1-page PDF receipts</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <>
              <Button variant="outline" size="sm" onClick={() => setHeadModal(true)}>+ Fee Head</Button>
              <Button variant="outline" size="sm" onClick={() => setStructureModal(true)}>+ Fee Structure</Button>
              <Button variant="outline" size="sm" onClick={() => { resetPicker(); setDiscountModal(true); }}>% Grant Discount</Button>
            </>
          )}
          <Button size="sm" onClick={() => { resetPicker(); setPaymentModal(true); }}>💵 Record Payment</Button>
        </div>
      </div>

      {reports && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="border-l-4 border-l-emerald-600">
            <div className="text-xs font-semibold text-slate-500 uppercase">Total Captured Collections</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">₹{reports.totalCollections || 0}</div>
          </Card>
          <Card className="border-l-4 border-l-primary-600">
            <div className="text-xs font-semibold text-slate-500 uppercase">Payment Mode Split</div>
            <div className="text-xs text-slate-700 mt-2 space-y-0.5">
              {(reports.onlineVsOffline || []).map((m) => (
                <div key={m._id} className="flex justify-between font-medium">
                  <span className="uppercase">{m._id}:</span>
                  <span>₹{m.total} ({m.count})</span>
                </div>
              ))}
              {(reports.onlineVsOffline || []).length === 0 && <span className="text-slate-400">No collections yet</span>}
            </div>
          </Card>
          <Card className="border-l-4 border-l-rose-600">
            <div className="text-xs font-semibold text-slate-500 uppercase">Pending Fee Defaulters</div>
            <div className="text-2xl font-extrabold text-rose-600 mt-1">{(reports.defaulters || []).length}</div>
          </Card>
        </div>
      )}

      {lastReceipt && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-emerald-900">
            <span className="font-bold">✓ Payment Recorded!</span> Receipt{' '}
            <span className="font-mono font-bold">{lastReceipt.receiptNo}</span> generated for{' '}
            <span className="font-semibold">{lastReceipt.studentName}</span> (₹{lastReceipt.amount}).
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => handleView(lastReceipt._id)}>
              👁️ View Receipt
            </Button>
            <Button size="sm" onClick={() => handleDownload(lastReceipt._id, lastReceipt.receiptNo)}>
              📄 Download PDF
            </Button>
            <Button size="sm" variant="outline" onClick={() => setLastReceipt(null)}>
              Dismiss
            </Button>
          </div>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        <Card title="Fee Heads" subtitle="Categorized fees (Tuition, Transport, Exam)">
          <Table headers={['Name', 'Type']}>
            {feeHeads.map((h) => (
              <tr key={h._id}>
                <td className="px-4 py-3 font-semibold text-slate-900 text-xs">{h.name}</td>
                <td className="px-4 py-3 capitalize text-xs text-slate-600">{h.type}</td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card title="Class Fee Structures" subtitle="Class-specific fee schedules">
          <Table headers={['Class', 'Fee Head', 'Term', 'Amount']}>
            {feeStructures.map((s) => (
              <tr key={s._id}>
                <td className="px-4 py-3 font-semibold text-slate-900 text-xs">{s.classId?.name || 'Class'}</td>
                <td className="px-4 py-3 text-xs text-slate-700">{s.feeHeadId?.name || 'Head'}</td>
                <td className="px-4 py-3 text-xs capitalize text-slate-500">{s.term?.replace('_', ' ')}</td>
                <td className="px-4 py-3 font-bold text-emerald-600 text-xs">₹{s.amount}</td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>

      {/* Discounts & Concessions */}
      <Card title="Student Discounts &amp; Concessions" subtitle="Audit-logged fee waivers &amp; scholarships">
        <Table headers={['Student', 'Concession Name', 'Discount', 'Reason']}>
          {discounts.map((d) => (
            <tr key={d._id}>
              <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                {d.studentId?.name || 'Student'} ({d.studentId?.admissionNo || 'N/A'})
              </td>
              <td className="px-4 py-3 text-xs text-slate-700">{d.name}</td>
              <td className="px-4 py-3 text-xs font-bold text-indigo-700">
                {d.type === 'percentage' ? `${d.value}%` : `₹${d.value}`}
              </td>
              <td className="px-4 py-3 text-xs text-slate-500">{d.reason}</td>
            </tr>
          ))}
        </Table>
        {discounts.length === 0 && (
          <div className="py-4 text-center text-xs text-slate-400">No discounts granted yet.</div>
        )}
      </Card>

      {/* Recent Receipts & PDF Downloads */}
      <Card title="Fee Receipts History" subtitle="View or download official 1-page PDF receipts">
        <div className="mb-4 flex justify-between items-center gap-3">
          <input
            type="text"
            value={receiptSearch}
            onChange={(e) => setReceiptSearch(e.target.value)}
            placeholder="Search by Receipt No, Student Name, or Admission No..."
            className="w-full max-w-md px-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50"
          />
        </div>
        <Table headers={['Receipt No', 'Student', 'Class', 'Mode', 'Amount (INR)', 'Date', 'Action']}>
          {receipts.map((r) => (
            <tr key={r._id} className="hover:bg-slate-50">
              <td className="px-4 py-3 font-mono font-bold text-xs text-primary-700">{r.receiptNo}</td>
              <td className="px-4 py-3 text-xs font-semibold text-slate-900">
                {r.studentName}
                <div className="text-[11px] font-normal text-slate-400">Adm: {r.admissionNo}</div>
              </td>
              <td className="px-4 py-3 text-xs text-slate-600">{`${r.className || ''} ${r.sectionName || ''}`.trim() || '—'}</td>
              <td className="px-4 py-3 font-mono text-xs uppercase text-slate-600">{r.mode}</td>
              <td className="px-4 py-3 font-bold text-xs text-emerald-700">₹{r.amount}</td>
              <td className="px-4 py-3 text-xs text-slate-500">{new Date(r.date || r.createdAt).toLocaleDateString()}</td>
              <td className="px-4 py-3">
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="outline" type="button" onClick={() => handleView(r._id)}>👁️ View</Button>
                  <Button size="sm" variant="outline" type="button" onClick={() => handleDownload(r._id, r.receiptNo)}>📄 PDF</Button>
                </div>
              </td>
            </tr>
          ))}
        </Table>
        {receipts.length === 0 && (
          <div className="py-6 text-center text-xs text-slate-400">No receipts found.</div>
        )}
      </Card>

      {/* Modal: New Head */}
      <Modal isOpen={headModal} onClose={() => setHeadModal(false)} title="Add Fee Head">
        <form onSubmit={handleCreateHead} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Head Name *</label>
            <input type="text" required value={headName} onChange={(e) => setHeadName(e.target.value)} placeholder="e.g. Tuition Fee" className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Type *</label>
            <select value={headType} onChange={(e) => setHeadType(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
              <option value="tuition">Tuition</option>
              <option value="admission">Admission</option>
              <option value="transport">Transport</option>
              <option value="exam">Exam</option>
              <option value="hostel">Hostel</option>
              <option value="library">Library</option>
              <option value="activity">Activity</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setHeadModal(false)}>Cancel</Button>
            <Button size="sm" loading={headSubmitting} type="submit">Create Head</Button>
          </div>
        </form>
      </Modal>

      {/* Modal: New Structure */}
      <Modal isOpen={structureModal} onClose={() => setStructureModal(false)} title="Create Class Fee Structure">
        <form onSubmit={handleCreateStructure} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Target Class *</label>
            <select required value={structClassId} onChange={(e) => setStructClassId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
              <option value="">Select Class</option>
              {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fee Head *</label>
              <select required value={structHeadId} onChange={(e) => setStructHeadId(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                <option value="">Select Head</option>
                {feeHeads.map((h) => <option key={h._id} value={h._id}>{h.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount (INR) *</label>
              <input type="number" min="0" required value={structAmount} onChange={(e) => setStructAmount(e.target.value)} placeholder="15000" className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Term</label>
              <select value={structTerm} onChange={(e) => setStructTerm(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                <option value="monthly">Monthly</option>
                <option value="quarterly">Quarterly</option>
                <option value="half_yearly">Half Yearly</option>
                <option value="annual">Annual</option>
                <option value="one_time">One Time</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Due Date *</label>
              <input type="date" required value={structDueDate} onChange={(e) => setStructDueDate(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setStructureModal(false)}>Cancel</Button>
            <Button size="sm" loading={structSubmitting} type="submit">Save Structure</Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Grant Discount */}
      <Modal isOpen={discountModal} onClose={() => setDiscountModal(false)} title="Grant Student Discount / Scholarship">
        <form onSubmit={handleGrantDiscount} className="space-y-3">
          {renderStudentPicker()}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Concession Name *</label>
            <input type="text" required value={discName} onChange={(e) => setDiscName(e.target.value)} placeholder="e.g. Sibling Discount" className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
              <select value={discType} onChange={(e) => setDiscType(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                <option value="fixed">Fixed (INR)</option>
                <option value="percentage">Percentage (%)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Value *</label>
              <input type="number" min="1" required value={discValue} onChange={(e) => setDiscValue(e.target.value)} placeholder="500" className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reason *</label>
            <input type="text" required value={discReason} onChange={(e) => setDiscReason(e.target.value)} placeholder="e.g. Academic merit / Sibling" className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setDiscountModal(false)}>Cancel</Button>
            <Button size="sm" loading={discSubmitting} type="submit" disabled={!selectedStudent}>Grant Discount</Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Record Offline Payment */}
      <Modal isOpen={paymentModal} onClose={() => setPaymentModal(false)} title="Record Offline Fee Payment">
        <form onSubmit={handleRecordPayment} className="space-y-3">
          {renderStudentPicker()}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount Paid (INR) *</label>
              <input type="number" min="1" required value={payAmount} onChange={(e) => setPayAmount(e.target.value)} placeholder="5000" className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Mode *</label>
              <select value={payMode} onChange={(e) => setPayMode(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                <option value="cash">Cash</option>
                <option value="cheque">Cheque</option>
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reference / Cheque No</label>
            <input type="text" value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="UTR / Cheque #" className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <input type="text" value={payNotes} onChange={(e) => setPayNotes(e.target.value)} placeholder="Optional remarks" className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setPaymentModal(false)}>Cancel</Button>
            <Button size="sm" loading={paySubmitting} type="submit" disabled={!selectedStudent}>Issue Receipt</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
