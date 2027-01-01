import React, { useState, useEffect } from 'react';
import { api } from '../../../services/api.js';
import { downloadReceiptPdf, viewReceiptPdf } from '../../../utils/downloadReceipt.js';
import { ensureRazorpayLoaded } from '../../../utils/razorpayCheckout.js';
import { Card, Button } from '../../../components/Card.jsx';
import { Modal } from '../../../components/Modal.jsx';
import { AttendanceCalendar } from '../../../components/AttendanceCalendar.jsx';
import { env } from '../../../config/env.js';

export function ParentDashboard() {
  const [data, setData] = useState(null);
  const [ledger, setLedger] = useState(null);
  const [results, setResults] = useState([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMessage, setPayMessage] = useState('');
  const [payError, setPayError] = useState('');
  const [photoModal, setPhotoModal] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const fetchDashboard = async (studentId) => {
    try {
      const dashUrl = studentId ? `/dashboard?studentId=${studentId}` : '/dashboard';
      const ledgerUrl = studentId ? `/fees/my-ledger?studentId=${studentId}` : '/fees/my-ledger';
      const [dashRes, ledgerRes] = await Promise.all([
        api.get(dashUrl),
        api.get(ledgerUrl).catch(() => ({ data: { data: null } })),
      ]);
      const dash = dashRes.data.data;
      setData(dash);
      setLedger(ledgerRes.data.data);
      const pending = dash?.activeChild?.fees?.pendingAmount ?? dash?.activeChild?.fees?.balance ?? 0;
      setPayAmount(pending > 0 ? String(pending) : '500');
      const activeId = dash?.activeChild?.student?.id || studentId || dash?.children?.[0]?.id;
      if (!selectedStudentId && dash?.children?.length > 0) {
        setSelectedStudentId(dash.children[0].id);
      }
      if (activeId) {
        const resRes = await api.get(`/exams/student/${activeId}/results`).catch(() => ({ data: { data: { results: [] } } }));
        setResults(resRes.data?.data?.results || []);
      }
    } catch (err) {
      console.error('Failed to load parent dashboard', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard(selectedStudentId);
  }, [selectedStudentId]);

  const handlePayOnline = async () => {
    setPayError('');
    setPayMessage('');
    const activeChild = data?.activeChild;
    const studentId = activeChild?.student?.id;
    const amountToPay = Number(payAmount);
    if (!studentId) {
      setPayError('Child profile not loaded yet. Please refresh.');
      return;
    }
    if (!amountToPay || amountToPay <= 0) {
      setPayError('Please enter a valid fee amount greater than 0.');
      return;
    }

    setPaying(true);
    try {
      const res = await api.post('/fees/pay/online/order', {
        studentId,
        amount: amountToPay,
      });

      const { orderId, amount, currency, keyId } = res.data.data;
      const RazorpayCtor = await ensureRazorpayLoaded();

      const options = {
        key: keyId,
        amount: Math.round(amount * 100),
        currency,
        name: env.APP_NAME,
        description: `Fee Payment for ${activeChild.student?.name}`,
        order_id: orderId,
        handler: async (response) => {
          try {
            await api.post('/fees/pay/online/verify', {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            setPayMessage('Payment verified and fee receipt generated!');
            fetchDashboard(selectedStudentId);
          } catch (verifyErr) {
            setPayError(verifyErr.response?.data?.message || 'Payment verification failed');
          }
        },
        modal: {
          ondismiss: () => setPaying(false),
        },
        theme: { color: '#1e3a8a' },
      };

      const rzp = new RazorpayCtor(options);
      rzp.on('payment.failed', (resp) => {
        setPayError(resp?.error?.description || 'Payment failed in Razorpay checkout');
      });
      rzp.open();
    } catch (err) {
      setPayError(err.response?.data?.message || err.message || 'Online payment failed. Please try again or pay at school.');
    } finally {
      setPaying(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading parent dashboard...</div>;
  }

  const { children = [], activeChild } = data || {};
  const student = activeChild?.student;
  const attendance = activeChild?.attendance;
  const fees = activeChild?.fees;
  const homework = activeChild?.homework || [];
  const schedule = activeChild?.todaySchedule || [];
  const payments = ledger?.payments || [];

  return (
    <div className="space-y-6">
      {children.length > 1 && (
        <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold text-slate-500 uppercase">Select Child:</span>
          <div className="flex flex-wrap gap-2">
            {children.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedStudentId(c.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  selectedStudentId === c.id
                    ? 'bg-primary-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {c.name} ({c.class})
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="bg-primary-900 text-white p-6 rounded-2xl shadow-lg flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div className="flex items-center gap-4">
          {student?.photoUrl ? (
            <img src={student.photoUrl} alt={student.name} className="w-16 h-16 rounded-2xl object-cover border-2 border-white/30 bg-white" />
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-primary-800 border-2 border-white/20 flex items-center justify-center text-xl font-bold">
              {student?.name?.charAt(0) || 'S'}
            </div>
          )}
          <div>
            <h2 className="text-2xl font-bold">{student?.name || 'Selected Child'}</h2>
            <p className="text-xs text-primary-200 mt-1">
              Class: {student?.class} - {student?.section} • Roll No: {student?.rollNo || 'N/A'} • Admission No: {student?.admissionNo}
            </p>
          </div>
        </div>
        {student?.id && (
          <div className="flex flex-col items-start md:items-end gap-1">
            <Button
              size="sm"
              variant="secondary"
              disabled={(student?.photoMaxChanges || 2) - (student?.photoUpdateCount || 0) <= 0}
              onClick={() => setPhotoModal(true)}
            >
              {student?.photoUrl ? 'Change Child ID Photo' : 'Upload Child ID Photo'}
            </Button>
            <span className="text-[11px] text-primary-200">
              {Math.max(0, (student?.photoMaxChanges || 2) - (student?.photoUpdateCount || 0)) > 0
                ? `${Math.max(0, (student?.photoMaxChanges || 2) - (student?.photoUpdateCount || 0))} change(s) left`
                : 'Photo locked (Contact Admin)'}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="border-l-4 border-l-primary-600">
          <div className="text-xs font-semibold text-slate-500 uppercase">Attendance</div>
          <div className="text-3xl font-extrabold text-primary-900 mt-1">{attendance?.percentage ?? 0}%</div>
          <div className="text-xs text-slate-500 mt-1">
            {attendance?.present || 0} / {attendance?.totalDays || 0} days present
          </div>
        </Card>

        <Card className="border-l-4 border-l-emerald-600">
          <div className="text-xs font-semibold text-slate-500 uppercase">Fee Balance</div>
          <div className="text-3xl font-extrabold text-slate-900 mt-1">
            ₹{fees?.pendingAmount ?? fees?.balance ?? 0}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Total Due: ₹{fees?.totalAmount ?? fees?.totalDue ?? 0} • Paid: ₹{fees?.paidAmount ?? fees?.totalPaid ?? 0}
          </div>
          {data?.onlinePaymentEnabled ? (
            <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-slate-100">
              <input
                type="number"
                min="1"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                placeholder="Amount (INR)"
                className="w-28 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
              <Button size="sm" loading={paying} onClick={handlePayOnline}>
                💳 Pay Online (Razorpay)
              </Button>
            </div>
          ) : (
            <div className="mt-3 pt-3 border-t border-slate-100 text-[11px] text-slate-500">
              Online fee payment is currently turned off. Please pay at school office.
            </div>
          )}
          {payMessage && (
            <div className="mt-2 p-2 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs">
              ✓ {payMessage}
            </div>
          )}
          {payError && (
            <div className="mt-2 p-2 rounded bg-rose-50 text-rose-800 border border-rose-200 text-xs">
              ✕ {payError}
            </div>
          )}
        </Card>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <Card title="Today's Schedule" subtitle="Periods & Subjects">
          {schedule.length === 0 ? (
            <p className="text-xs text-slate-400 py-3 italic">No classes scheduled.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {schedule.map((s, idx) => (
                <div key={idx} className="py-2.5 flex justify-between items-center">
                  <div>
                    <div className="font-semibold text-xs text-slate-900">{s.subjectId?.name}</div>
                    <div className="text-[11px] text-slate-400">{s.teacherId?.name}</div>
                  </div>
                  <div className="text-xs font-bold text-primary-700">
                    {s.startTime} - {s.endTime}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Homework & Assignments" subtitle="Due dates">
          {homework.length === 0 ? (
            <p className="text-xs text-slate-400 py-3 italic">No homework assignments.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {homework.map((hw, idx) => (
                <div key={idx} className="py-2.5">
                  <div className="flex justify-between">
                    <span className="font-semibold text-xs text-slate-900">{hw.title}</span>
                    <span className="text-[11px] text-rose-600 font-semibold">
                      Due: {new Date(hw.dueDate).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{hw.description}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {payments.length > 0 && (
        <Card title="Payment History" subtitle="Paid fee transactions & downloadable receipts">
          <div className="divide-y divide-slate-100">
            {payments.map((p) => (
              <div key={p._id} className="py-2.5 flex flex-wrap justify-between items-center gap-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-900">{p.receiptNo}</span>
                  <span className="ml-2 text-slate-400">{new Date(p.createdAt).toLocaleDateString()}</span>
                </div>
                <div className="flex items-center gap-4">
                  <div className="font-bold text-emerald-700">₹{p.amount} ({p.mode})</div>
                  {p.receiptId && (
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => viewReceiptPdf(p.receiptId).catch(() => alert('Failed to open receipt'))}
                        className="text-slate-700 hover:underline font-semibold"
                      >
                        👁️ View
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadReceiptPdf(p.receiptId, p.receiptNo).catch(() => alert('Failed to download receipt'))}
                        className="text-primary-600 hover:underline font-semibold"
                      >
                        📄 PDF
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid md:grid-cols-2 gap-6">
        <Card title="Child Attendance Calendar" subtitle="View daily attendance across past months">
          {student?.id && <AttendanceCalendar studentId={student.id} />}
        </Card>

        <Card title="Exam Results & Report Cards" subtitle="Published subject scores and percentages">
          {results.length === 0 ? (
            <p className="text-xs text-slate-400 py-3 italic">No exam results available yet.</p>
          ) : (
            <div className="space-y-4">
              {results.map((r) => (
                <div key={r.exam?._id} className="border rounded-xl p-3 bg-slate-50 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-xs text-slate-900">{r.exam?.name}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      r.result === 'PASS' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}>
                      {r.result} ({r.percentage}%) • {r.totalObtained}/{r.totalMax}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-200 text-xs">
                    {(r.subjects || []).map((sub) => (
                      <div key={sub._id} className="py-1.5 flex justify-between">
                        <span className="text-slate-700">{sub.subjectId?.name}</span>
                        <span className="font-semibold text-slate-900">
                          {sub.marksObtained}/{sub.maxMarks} ({sub.grade})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Modal isOpen={photoModal} onClose={() => setPhotoModal(false)} title="Upload Child ID Card Photo">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!photoFile || !student?.id) return;
            setUploadingPhoto(true);
            try {
              const fd = new FormData();
              fd.append('photo', photoFile);
              await api.post(`/students/${student.id}/photo`, fd, {
                headers: { 'Content-Type': 'multipart/form-data' },
              });
              setPhotoFile(null);
              setPhotoModal(false);
              await fetchDashboard(student.id);
            } catch (err) {
              alert(err.response?.data?.message || 'Photo upload failed');
            } finally {
              setUploadingPhoto(false);
            }
          }}
          className="space-y-3"
        >
          <p className="text-xs text-slate-600">
            Used for the child&apos;s official School ID Card (max 1 MB). Limited to {student?.photoMaxChanges || 2} updates; uploading replaces and deletes the old photo.
          </p>
          <input
            type="file"
            required
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0] || null;
              if (f && f.size > 1024 * 1024) {
                alert('Photo size must be 1 MB or less.');
                e.target.value = '';
                setPhotoFile(null);
                return;
              }
              setPhotoFile(f);
            }}
            className="w-full text-xs"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setPhotoModal(false)}>Cancel</Button>
            <Button size="sm" loading={uploadingPhoto} type="submit" disabled={!photoFile}>Upload Photo</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
