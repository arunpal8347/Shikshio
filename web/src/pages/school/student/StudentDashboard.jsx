import React, { useState, useEffect } from 'react';
import { api } from '../../../services/api.js';
import { downloadReceiptPdf, viewReceiptPdf } from '../../../utils/downloadReceipt.js';
import { ensureRazorpayLoaded } from '../../../utils/razorpayCheckout.js';
import { Card, Button } from '../../../components/Card.jsx';
import { Modal } from '../../../components/Modal.jsx';
import { AttendanceCalendar } from '../../../components/AttendanceCalendar.jsx';
import { env } from '../../../config/env.js';

export function StudentDashboard() {
  const [data, setData] = useState(null);
  const [ledger, setLedger] = useState(null);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMessage, setPayMessage] = useState('');
  const [payError, setPayError] = useState('');
  const [photoModal, setPhotoModal] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoMessage, setPhotoMessage] = useState('');

  const fetchDashboard = async () => {
    try {
      const [dashRes, ledgerRes] = await Promise.all([
        api.get('/dashboard'),
        api.get('/fees/my-ledger').catch(() => ({ data: { data: null } })),
      ]);
      const dash = dashRes.data.data;
      setData(dash);
      setLedger(ledgerRes.data.data);
      const pending = dash?.fees?.pendingAmount ?? dash?.fees?.balance ?? 0;
      setPayAmount(pending > 0 ? String(pending) : '500');
      if (dash?.student?.id) {
        const resRes = await api.get(`/exams/student/${dash.student.id}/results`).catch(() => ({ data: { data: { results: [] } } }));
        setResults(resRes.data?.data?.results || []);
      }
    } catch (err) {
      console.error('Failed to load student dashboard', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const handlePayOnline = async () => {
    setPayError('');
    setPayMessage('');
    const studentId = data?.student?.id;
    const amountToPay = Number(payAmount);
    if (!studentId) {
      setPayError('Student profile not loaded yet. Please refresh.');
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
        description: 'Student Fee Payment',
        order_id: orderId,
        handler: async (response) => {
          try {
            await api.post('/fees/pay/online/verify', {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            setPayMessage('Payment verified and fee receipt generated!');
            fetchDashboard();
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

  const downloadReceipt = async (receiptId, receiptNo) => {
    try {
      const res = await api.get(`/fees/receipts/${receiptId}/download`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${receiptNo || 'receipt'}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      alert('Failed to download receipt');
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-slate-500">Loading student dashboard...</div>;
  }

  const { student, attendance, fees, homework = [], todaySchedule = [], recentNotices = [] } = data || {};
  const payments = ledger?.payments || [];
  const remainingPhotoChanges = Math.max(0, (student?.photoMaxChanges || 2) - (student?.photoUpdateCount || 0));

  const handlePhotoUpload = async (e) => {
    e.preventDefault();
    if (!photoFile || !student?.id) return;
    setUploadingPhoto(true);
    setPhotoMessage('');
    try {
      const fd = new FormData();
      fd.append('photo', photoFile);
      await api.post(`/students/${student.id}/photo`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setPhotoFile(null);
      setPhotoModal(false);
      setPhotoMessage('Profile photo updated! Old photo removed.');
      await fetchDashboard();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to upload profile photo');
    } finally {
      setUploadingPhoto(false);
    }
  };

  return (
    <div className="space-y-6">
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
            <h2 className="text-2xl font-bold">{student?.name || 'Student'}</h2>
            <p className="text-xs text-primary-200 mt-1">
              Class: {student?.class} - {student?.section} • Roll No: {student?.rollNo || 'N/A'} • Admission No: {student?.admissionNo}
            </p>
          </div>
        </div>
        <div className="flex flex-col items-start md:items-end gap-1">
          <Button
            size="sm"
            variant="secondary"
            disabled={remainingPhotoChanges <= 0}
            onClick={() => setPhotoModal(true)}
          >
            {student?.photoUrl ? 'Change ID Photo' : 'Upload ID Photo'}
          </Button>
          <span className="text-[11px] text-primary-200">
            {remainingPhotoChanges > 0
              ? `${remainingPhotoChanges} photo upload(s) remaining`
              : 'Photo locked (Ask School Admin to unlock)'}
          </span>
        </div>
      </div>

      {photoMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-xl text-xs">
          {photoMessage}
        </div>
      )}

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
        <Card title="Today's Classes" subtitle="Class timetable for today">
          {todaySchedule.length === 0 ? (
            <p className="text-xs text-slate-400 py-3 italic">No classes scheduled today.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {todaySchedule.map((s, idx) => (
                <div key={idx} className="py-2.5 flex justify-between items-center">
                  <div>
                    <div className="font-semibold text-xs text-slate-900">{s.subjectId?.name}</div>
                    <div className="text-[11px] text-slate-400">{s.teacherId?.name}</div>
                  </div>
                  <div className="text-right text-xs font-bold text-primary-700">
                    {s.startTime} - {s.endTime}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Homework Assignments" subtitle="Due assignments">
          {homework.length === 0 ? (
            <p className="text-xs text-slate-400 py-3 italic">No pending assignments.</p>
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

      <div className="grid md:grid-cols-2 gap-6">
        <Card title="Fee Receipts" subtitle="Downloadable PDF receipts">
          {payments.length === 0 ? (
            <p className="text-xs text-slate-400 py-3 italic">No fee receipts available.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {payments.map((p) => (
                <div key={p._id} className="py-2.5 flex justify-between items-center text-xs">
                  <div>
                    <div className="font-semibold text-slate-900">{p.receiptNo}</div>
                    <div className="text-[11px] text-slate-400">{new Date(p.createdAt).toLocaleDateString()} • ₹{p.amount} ({p.mode})</div>
                  </div>
                  {p.receiptId && (
                    <div className="flex items-center gap-3">
                      <button onClick={() => viewReceiptPdf(p.receiptId).catch(() => alert('Failed to open receipt'))} className="text-slate-700 hover:underline font-semibold">
                        👁️ View
                      </button>
                      <button onClick={() => downloadReceipt(p.receiptId, p.receiptNo)} className="text-primary-600 hover:underline font-semibold">
                        📄 Download PDF
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Notices" subtitle="School announcements">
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

      <div className="grid md:grid-cols-2 gap-6">
        <Card title="Attendance Calendar" subtitle="Inspect past dates month-by-month">
          {student?.id && <AttendanceCalendar studentId={student.id} />}
        </Card>

        <Card title="Exam Results & Report Cards" subtitle="Published subject marks & overall grades">
          {results.length === 0 ? (
            <p className="text-xs text-slate-400 py-3 italic">No exam marks published yet.</p>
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

      <Modal isOpen={photoModal} onClose={() => setPhotoModal(false)} title="Upload Student ID Card Photo">
        <form onSubmit={handlePhotoUpload} className="space-y-3">
          <p className="text-xs text-slate-600">
            This photo is printed on your official School ID Card (max 1 MB). You have <strong>{remainingPhotoChanges}</strong> upload(s) remaining. Uploading a new photo automatically deletes the previous one.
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
