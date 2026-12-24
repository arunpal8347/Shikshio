import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../../services/api.js';
import { useSubdomain } from '../../../context/SubdomainContext.jsx';
import { Card, Button } from '../../../components/Card.jsx';
import { Modal, Table } from '../../../components/Modal.jsx';

const EMPTY_FORM = {
  admissionNo: '',
  name: '',
  classId: '',
  sectionId: '',
  rollNo: '',
  dob: '',
  gender: 'male',
  mobile: '',
  email: '',
  address: '',
  bloodGroup: '',
  category: 'General',
  previousSchool: '',
  parentName: '',
  parentMobile: '',
  parentEmail: '',
  parentRelation: 'Father',
};

export function StudentsPage() {
  const { schoolInfo } = useSubdomain();
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [showInactive, setShowInactive] = useState(false);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  // Modals
  const [formModal, setFormModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const [idCardStudent, setIdCardStudent] = useState(null);
  const [photoFile, setPhotoFile] = useState(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [bulkModal, setBulkModal] = useState(false);
  const [markOutModal, setMarkOutModal] = useState(false);
  const [promoteModal, setPromoteModal] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Bulk upload file
  const [bulkFile, setBulkFile] = useState(null);
  const [bulkResult, setBulkResult] = useState(null);

  // Mark out fields
  const [leftReason, setLeftReason] = useState('transferred');
  const [leftRemarks, setLeftRemarks] = useState('');

  // Promotion fields
  const [promoFromClass, setPromoFromClass] = useState('');
  const [promoFromSection, setPromoFromSection] = useState('');
  const [promoToClass, setPromoToClass] = useState('');
  const [promoToSection, setPromoToSection] = useState('');
  const [promoCandidates, setPromoCandidates] = useState([]);
  const [passOutIds, setPassOutIds] = useState([]);

  const fetchStudents = useCallback(async () => {
    try {
      const [resStd, resCls, resSec] = await Promise.all([
        api.get('/students', {
          params: {
            status: showInactive ? 'inactive' : 'active',
            limit: 100,
            search: search.trim() || undefined,
          },
        }),
        api.get('/academics/classes'),
        api.get('/academics/sections'),
      ]);
      setStudents(Array.isArray(resStd.data.data) ? resStd.data.data : resStd.data.data?.students || []);
      setClasses(resCls.data.data || []);
      setSections(resSec.data.data || []);
    } catch (err) {
      console.error('Failed to load students', err);
    } finally {
      setLoading(false);
    }
  }, [showInactive, search]);

  useEffect(() => {
    fetchStudents();
  }, [fetchStudents]);

  const classSections = sections.filter(
    (sec) => (sec.classId?._id || sec.classId) === form.classId
  );

  const openAddModal = async () => {
    setEditingStudent(null);
    let nextAdm = '';
    try {
      const res = await api.get('/students/next-admission-no');
      nextAdm = res.data.data?.nextAdmissionNo || '';
    } catch {
      nextAdm = '';
    }
    setForm({ ...EMPTY_FORM, admissionNo: nextAdm });
    setFormModal(true);
  };

  const openEditModal = (s) => {
    setEditingStudent(s);
    setForm({
      admissionNo: s.admissionNo || '',
      name: s.name || '',
      classId: s.classId?._id || s.classId || '',
      sectionId: s.sectionId?._id || s.sectionId || '',
      rollNo: s.rollNo || '',
      dob: s.dob ? new Date(s.dob).toISOString().slice(0, 10) : '',
      gender: s.gender || 'male',
      mobile: s.mobile || '',
      email: s.email || '',
      address: s.address || '',
      bloodGroup: s.bloodGroup || '',
      category: s.category || 'General',
      previousSchool: s.previousSchool || '',
      parentName: s.parentId?.name || s.parentName || '',
      parentMobile: s.parentId?.mobile || s.parentMobile || '',
      parentEmail: s.parentId?.email || '',
      parentRelation: s.parentRelation || 'Father',
    });
    setFormModal(true);
  };

  const handleSaveStudent = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      const payload = {
        admissionNo: form.admissionNo.trim(),
        name: form.name.trim(),
        classId: form.classId,
        sectionId: form.sectionId,
        rollNo: form.rollNo.trim(),
        dob: form.dob,
        gender: form.gender,
        mobile: form.mobile.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
        bloodGroup: form.bloodGroup.trim(),
        category: form.category.trim() || 'General',
        previousSchool: form.previousSchool.trim(),
        parentName: form.parentName.trim(),
        parentMobile: (form.parentMobile || form.mobile).trim(),
        parentEmail: form.parentEmail.trim(),
        parentRelation: form.parentRelation,
      };

      if (editingStudent) {
        await api.put(`/students/${editingStudent._id}`, payload);
        alert('Student profile updated successfully!');
      } else {
        const res = await api.post('/students', payload);
        const created = res.data.data;
        alert(`Student enrolled!\nAdmission No: ${created.student?.admissionNo}\nStudent Login ID: ${created.credentials?.loginId || form.mobile}\nPassword Rule: ${created.credentials?.passwordRule || 'FIRSTNAME + DDMMYYYY'}`);
      }

      setFormModal(false);
      setEditingStudent(null);
      setForm(EMPTY_FORM);
      fetchStudents();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save student');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkOut = async (e) => {
    e.preventDefault();
    if (!selectedStudent) return;
    setSubmitting(true);
    try {
      await api.post(`/students/${selectedStudent._id}/mark-out`, {
        reason: leftReason,
        remarks: leftRemarks,
      });
      setMarkOutModal(false);
      setLeftRemarks('');
      fetchStudents();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to mark out student');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReactivate = async (student) => {
    if (!window.confirm(`Reactivate ${student.name}?`)) return;
    try {
      await api.post(`/students/${student._id}/reactivate`, {});
      fetchStudents();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to reactivate student');
    }
  };

  const handleResetPassword = async (student) => {
    if (!window.confirm(`Reset password for ${student.name} back to default?`)) return;
    try {
      const uid = student.userId?._id || student.userId;
      const res = await api.post(`/users/${uid}/reset-password`);
      alert(`Password reset to default!\nLogin ID: ${res.data.data.loginId}\nRule: ${res.data.data.defaultPasswordRule}`);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to reset password');
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const res = await api.get('/bulk-upload/template/student', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'student_bulk_upload_template.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      alert('Failed to download template');
    }
  };

  const handleUploadBulk = async (e) => {
    e.preventDefault();
    if (!bulkFile) return;

    setSubmitting(true);
    const formData = new FormData();
    formData.append('file', bulkFile);

    try {
      const res = await api.post('/bulk-upload/students', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setBulkResult(res.data.data);
      fetchStudents();
    } catch (err) {
      alert(err.response?.data?.message || 'Bulk upload failed');
    } finally {
      setSubmitting(false);
    }
  };

  const loadPromoPreview = async (cid, sid) => {
    if (!cid) {
      setPromoCandidates([]);
      return;
    }
    try {
      const res = await api.get('/students', {
        params: { classId: cid, sectionId: sid || undefined, status: 'active', limit: 100 },
      });
      setPromoCandidates(Array.isArray(res.data.data) ? res.data.data : []);
      setPassOutIds([]);
    } catch {
      setPromoCandidates([]);
    }
  };

  const handlePromote = async (e) => {
    e.preventDefault();
    if (!promoFromClass || !promoToClass || !promoToSection) {
      alert('Select source class and destination class/section');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        fromClassId: promoFromClass,
        toClassId: promoToClass,
        toSectionId: promoToSection,
        passOutStudentIds: passOutIds,
      };
      if (promoFromSection) payload.fromSectionId = promoFromSection;
      const res = await api.post('/students/promote', payload);
      alert(res.data.message);
      setPromoteModal(false);
      fetchStudents();
    } catch (err) {
      alert(err.response?.data?.message || 'Promotion failed');
    } finally {
      setSubmitting(false);
    }
  };

  const promoFromSecs = sections.filter((s) => (s.classId?._id || s.classId) === promoFromClass);
  const promoToSecs = sections.filter((s) => (s.classId?._id || s.classId) === promoToClass);

  const handleUploadStudentPhoto = async (e) => {
    e.preventDefault();
    if (!idCardStudent || !photoFile) return;
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append('photo', photoFile);
      const res = await api.post(`/students/${idCardStudent._id}/photo`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const updated = res.data.data;
      setIdCardStudent((prev) => ({ ...prev, ...updated }));
      setPhotoFile(null);
      fetchStudents();
    } catch (err) {
      alert(err.response?.data?.message || 'Photo upload failed');
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleUnlockPhoto = async (stuId) => {
    try {
      await api.post(`/students/${stuId}/unlock-photo`);
      setIdCardStudent((prev) => (prev ? { ...prev, photoUpdateCount: 0 } : prev));
      fetchStudents();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to unlock photo changes');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Students Management</h2>
          <p className="text-xs text-slate-500">Auto admission numbers, full profiles, edits, bulk upload & class promotion</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowInactive(!showInactive)}>
            {showInactive ? 'Show Active Students' : 'Show Left / Inactive'}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setPromoteModal(true)}>
            🎓 Promote Class
          </Button>
          <Button variant="outline" size="sm" onClick={() => setBulkModal(true)}>
            📥 Bulk Upload
          </Button>
          <Button size="sm" onClick={openAddModal}>
            + Add Student
          </Button>
        </div>
      </div>

      <Card>
        <div className="mb-4 flex items-center gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Name, Admission No, or Mobile..."
            className="w-full max-w-md px-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50"
          />
        </div>

        <Table headers={['Name & Admission No', 'Class & Section', 'Login ID / Mobile', 'Address & Parent', 'Status', 'Actions']}>
          {students.map((s) => (
            <tr key={s._id} className="hover:bg-slate-50">
              <td className="px-4 py-3">
                <div className="flex items-center gap-2.5">
                  {s.photoUrl ? (
                    <img src={s.photoUrl} alt={s.name} className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0" />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center text-xs font-bold shrink-0">
                      {s.name?.charAt(0) || 'S'}
                    </div>
                  )}
                  <div>
                    <div className="font-semibold text-slate-900 text-xs">{s.name}</div>
                    <div className="text-[11px] text-slate-400">Adm: {s.admissionNo} • Roll: {s.rollNo || 'N/A'}</div>
                  </div>
                </div>
              </td>
              <td className="px-4 py-3 text-xs text-slate-700">
                {s.classId?.name || 'Class'} - {s.sectionId?.name || 'Sec'}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-slate-600">
                {s.userId?.loginId || s.loginId || s.mobile}
              </td>
              <td className="px-4 py-3 text-xs text-slate-500 max-w-xs">
                <div className="truncate">{s.address || 'No address'}</div>
                <div className="text-[11px] text-slate-400">
                  {s.parentId?.name || s.parentName} {s.parentId?.email ? `• ${s.parentId.email}` : ''}
                </div>
              </td>
              <td className="px-4 py-3">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    s.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {s.status === 'active' ? 'Active' : 'Left'}
                </span>
              </td>
              <td className="px-4 py-3 text-xs space-x-2 whitespace-nowrap">
                {s.status === 'active' ? (
                  <>
                    <button onClick={() => { setIdCardStudent(s); setPhotoFile(null); }} className="text-emerald-700 hover:underline font-medium">
                      ID Card
                    </button>
                    <button onClick={() => openEditModal(s)} className="text-indigo-600 hover:underline font-medium">
                      Edit
                    </button>
                    <button onClick={() => handleResetPassword(s)} className="text-primary-600 hover:underline font-medium">
                      Reset Pwd
                    </button>
                    <button onClick={() => { setSelectedStudent(s); setMarkOutModal(true); }} className="text-rose-600 hover:underline font-medium">
                      Mark Out
                    </button>
                  </>
                ) : (
                  <>
                    <span className="text-slate-400 mr-2">{s.leftReason}</span>
                    <button onClick={() => handleReactivate(s)} className="text-emerald-600 hover:underline font-medium">
                      Reactivate
                    </button>
                  </>
                )}
              </td>
            </tr>
          ))}
        </Table>
        {!loading && students.length === 0 && (
          <div className="py-6 text-center text-xs text-slate-400">No students found.</div>
        )}
      </Card>

      {/* Add / Edit Student Modal */}
      <Modal
        isOpen={formModal}
        onClose={() => { setFormModal(false); setEditingStudent(null); }}
        title={editingStudent ? `Edit Student: ${editingStudent.name}` : 'Enroll New Student'}
      >
        <form onSubmit={handleSaveStudent} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
              <input type="text" required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Admission No (Auto)</label>
              <input type="text" required value={form.admissionNo} onChange={(e) => setForm((p) => ({ ...p, admissionNo: e.target.value }))} className="w-full px-3 py-2 text-sm border rounded-lg font-mono bg-slate-50" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Class *</label>
              <select
                required
                value={form.classId}
                onChange={(e) => setForm((p) => ({ ...p, classId: e.target.value, sectionId: '' }))}
                className="w-full px-3 py-2 text-sm border rounded-lg"
              >
                <option value="">Select Class</option>
                {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Section *</label>
              <select required value={form.sectionId} onChange={(e) => setForm((p) => ({ ...p, sectionId: e.target.value }))} className="w-full px-3 py-2 text-sm border rounded-lg">
                <option value="">Select Section</option>
                {classSections.map((sec) => <option key={sec._id} value={sec._id}>{sec.name}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date of Birth *</label>
              <input type="date" required value={form.dob} onChange={(e) => setForm((p) => ({ ...p, dob: e.target.value }))} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mobile (10 digits) *</label>
              <input type="tel" required pattern="\d{10}" value={form.mobile} onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))} placeholder="9876543210" className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Gender</label>
                <select value={form.gender} onChange={(e) => setForm((p) => ({ ...p, gender: e.target.value }))} className="w-full px-2 py-2 text-xs border rounded-lg">
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Roll No</label>
                <input type="text" value={form.rollNo} onChange={(e) => setForm((p) => ({ ...p, rollNo: e.target.value }))} placeholder="1" className="w-full px-2 py-2 text-xs border rounded-lg" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Residential Address</label>
              <input type="text" value={form.address} onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))} placeholder="House no, Street, City, PIN" className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Student Email (Optional)</label>
              <input type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} placeholder="student@gmail.com" className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Blood Group</label>
              <input type="text" value={form.bloodGroup} onChange={(e) => setForm((p) => ({ ...p, bloodGroup: e.target.value }))} placeholder="O+" className="w-full px-3 py-2 text-xs border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <input type="text" value={form.category} onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))} placeholder="General" className="w-full px-3 py-2 text-xs border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Previous School</label>
              <input type="text" value={form.previousSchool} onChange={(e) => setForm((p) => ({ ...p, previousSchool: e.target.value }))} placeholder="Optional" className="w-full px-3 py-2 text-xs border rounded-lg" />
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3">
            <span className="text-xs font-semibold text-slate-700 block mb-2">Parent / Guardian * (Linked Login & Fee Receipt Emails)</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Parent Name *</label>
                <input type="text" required value={form.parentName} onChange={(e) => setForm((p) => ({ ...p, parentName: e.target.value }))} placeholder="Parent Name" className="w-full px-3 py-2 text-sm border rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Parent Mobile *</label>
                <input type="tel" required pattern="\d{10}" value={form.parentMobile} onChange={(e) => setForm((p) => ({ ...p, parentMobile: e.target.value }))} placeholder="10 digits" className="w-full px-3 py-2 text-sm border rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Parent Email (for Fee Receipts)</label>
                <input type="email" value={form.parentEmail} onChange={(e) => setForm((p) => ({ ...p, parentEmail: e.target.value }))} placeholder="parent@gmail.com" className="w-full px-3 py-2 text-sm border rounded-lg" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Relation</label>
                <select value={form.parentRelation} onChange={(e) => setForm((p) => ({ ...p, parentRelation: e.target.value }))} className="w-full px-3 py-2 text-sm border rounded-lg">
                  <option value="Father">Father</option>
                  <option value="Mother">Mother</option>
                  <option value="Guardian">Guardian</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setFormModal(false)}>Cancel</Button>
            <Button size="sm" loading={submitting} type="submit">
              {editingStudent ? 'Save Changes' : 'Enroll Student'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Bulk Upload Modal */}
      <Modal isOpen={bulkModal} onClose={() => { setBulkModal(false); setBulkResult(null); }} title="Bulk Student Upload">
        <div className="space-y-4">
          <p className="text-xs text-slate-600">
            Download the blank Excel upload template (includes 1 sample row showing the required column format), fill in new students, and upload it below. Sibling mobile numbers auto-receive <code>-2</code>, <code>-3</code> suffixes.
          </p>

          <Button variant="outline" size="sm" onClick={handleDownloadTemplate}>
            📄 Download Blank Upload Template (Sample Row)
          </Button>

          <form onSubmit={handleUploadBulk} className="border-t border-slate-100 pt-3 space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Upload Completed Spreadsheet (.xlsx)</label>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                required
                onChange={(e) => setBulkFile(e.target.files[0])}
                className="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-primary-50 file:text-primary-700 hover:file:bg-primary-100"
              />
            </div>

            {bulkResult && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
                <div className="font-bold text-slate-900">Import Summary:</div>
                <div>Created: <span className="text-emerald-600 font-bold">{bulkResult.createdCount || 0}</span></div>
                <div>Skipped / Errors: <span className="text-rose-600 font-bold">{bulkResult.errors?.length || 0}</span></div>
                {bulkResult.errors?.length > 0 && (
                  <div className="max-h-24 overflow-y-auto text-[11px] text-rose-700 mt-1">
                    {bulkResult.errors.map((e, i) => <div key={i}>Row {e.row}: {e.error}</div>)}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" type="button" onClick={() => setBulkModal(false)}>Close</Button>
              <Button size="sm" loading={submitting} type="submit">Validate & Import</Button>
            </div>
          </form>
        </div>
      </Modal>

      {/* Mark Out Modal */}
      <Modal isOpen={markOutModal} onClose={() => setMarkOutModal(false)} title="Mark Student Out (Left School)">
        <form onSubmit={handleMarkOut} className="space-y-4">
          <p className="text-xs text-slate-600">
            Marking <span className="font-semibold text-slate-900">{selectedStudent?.name}</span> as inactive revokes login immediately while retaining all attendance & fee records.
          </p>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Reason *</label>
            <select value={leftReason} onChange={(e) => setLeftReason(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
              <option value="transferred">Transferred</option>
              <option value="passed_out">Passed Out / Graduated</option>
              <option value="dropped_out">Dropped Out</option>
              <option value="fees_default">Fee Default</option>
              <option value="other">Other</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Remarks</label>
            <textarea rows={2} value={leftRemarks} onChange={(e) => setLeftRemarks(e.target.value)} placeholder="TC number or exit remarks..." className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setMarkOutModal(false)}>Cancel</Button>
            <Button variant="danger" size="sm" loading={submitting} type="submit">Confirm Mark Out</Button>
          </div>
        </form>
      </Modal>

      {/* Bulk Class Promotion Modal */}
      <Modal isOpen={promoteModal} onClose={() => setPromoteModal(false)} title="Academic-Year Class Promotion">
        <form onSubmit={handlePromote} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">From Class *</label>
              <select
                required
                value={promoFromClass}
                onChange={(e) => {
                  setPromoFromClass(e.target.value);
                  setPromoFromSection('');
                  loadPromoPreview(e.target.value, '');
                }}
                className="w-full px-3 py-2 text-sm border rounded-lg"
              >
                <option value="">Select Class</option>
                {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">From Section (Optional)</label>
              <select
                value={promoFromSection}
                onChange={(e) => {
                  setPromoFromSection(e.target.value);
                  loadPromoPreview(promoFromClass, e.target.value);
                }}
                className="w-full px-3 py-2 text-sm border rounded-lg"
              >
                <option value="">All Sections</option>
                {promoFromSecs.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Promote To Class *</label>
              <select
                required
                value={promoToClass}
                onChange={(e) => {
                  setPromoToClass(e.target.value);
                  setPromoToSection('');
                }}
                className="w-full px-3 py-2 text-sm border rounded-lg"
              >
                <option value="">Select Target Class</option>
                {classes.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Promote To Section *</label>
              <select required value={promoToSection} onChange={(e) => setPromoToSection(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                <option value="">Select Target Section</option>
                {promoToSecs.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
              </select>
            </div>
          </div>

          {promoCandidates.length > 0 && (
            <div className="border rounded-lg p-3 bg-slate-50 space-y-2">
              <div className="text-xs font-semibold text-slate-700">
                Preview ({promoCandidates.length} active students) — check any to mark Passed Out instead:
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1 text-xs">
                {promoCandidates.map((st) => (
                  <label key={st._id} className="flex items-center justify-between py-1 px-2 bg-white rounded border">
                    <span>{st.name} ({st.admissionNo})</span>
                    <span className="flex items-center gap-1.5 text-[11px] text-rose-600">
                      <input
                        type="checkbox"
                        checked={passOutIds.includes(st._id)}
                        onChange={(e) =>
                          setPassOutIds((prev) =>
                            e.target.checked ? [...prev, st._id] : prev.filter((id) => id !== st._id)
                          )
                        }
                      />
                      Pass Out
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setPromoteModal(false)}>Cancel</Button>
            <Button size="sm" loading={submitting} type="submit">Confirm Promotion</Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(idCardStudent)}
        onClose={() => setIdCardStudent(null)}
        title="Online Student ID Card"
        maxWidth="max-w-lg"
      >
        {idCardStudent && (
          <div className="space-y-4">
            <div className="print-id-card border-2 border-primary-800 rounded-2xl overflow-hidden bg-white shadow-md">
              <div className="bg-primary-900 text-white px-4 py-3 flex items-center gap-3">
                <img
                  src={schoolInfo?.logo || '/shikshio-logo.jpg'}
                  alt="Logo"
                  className="w-10 h-10 rounded-lg bg-white p-0.5 object-contain"
                />
                <div>
                  <h4 className="font-bold text-sm leading-tight">{schoolInfo?.name || 'School ERP'}</h4>
                  <p className="text-[10px] text-primary-200 uppercase tracking-wider">Student Identity Card</p>
                </div>
              </div>
              <div className="p-4 flex gap-4 items-start">
                <div className="w-24 h-28 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center shrink-0">
                  {idCardStudent.photoUrl ? (
                    <img src={idCardStudent.photoUrl} alt={idCardStudent.name} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-[11px] text-slate-400 text-center px-2">No Photo</span>
                  )}
                </div>
                <div className="text-xs space-y-1 flex-1">
                  <p className="font-bold text-base text-slate-900">{idCardStudent.name}</p>
                  <p className="text-slate-600"><span className="font-semibold">Adm No:</span> {idCardStudent.admissionNo}</p>
                  <p className="text-slate-600"><span className="font-semibold">Class:</span> {idCardStudent.classId?.name} - {idCardStudent.sectionId?.name} {idCardStudent.rollNo ? `(Roll ${idCardStudent.rollNo})` : ''}</p>
                  <p className="text-slate-600"><span className="font-semibold">DOB:</span> {idCardStudent.dob ? new Date(idCardStudent.dob).toLocaleDateString() : '—'} {idCardStudent.bloodGroup ? `• Blood: ${idCardStudent.bloodGroup}` : ''}</p>
                  <p className="text-slate-600"><span className="font-semibold">Guardian:</span> {idCardStudent.parentId?.name || '—'} ({idCardStudent.mobile})</p>
                  <p className="text-slate-500 text-[11px] truncate">{idCardStudent.address || ''}</p>
                </div>
              </div>
            </div>

            <div className="flex justify-between items-center bg-slate-50 p-3 rounded-xl border text-xs">
              <div>
                <p className="font-semibold text-slate-700">Student/Parent Photo Changes</p>
                <p className="text-[11px] text-slate-500">
                  Used: {idCardStudent.photoUpdateCount || 0} / {idCardStudent.photoMaxChanges || 2}
                </p>
              </div>
              <div className="flex gap-2">
                {(idCardStudent.photoUpdateCount || 0) >= (idCardStudent.photoMaxChanges || 2) && (
                  <Button variant="outline" size="sm" type="button" onClick={() => handleUnlockPhoto(idCardStudent._id)}>
                    Unlock Student Upload
                  </Button>
                )}
                <Button size="sm" variant="secondary" type="button" onClick={() => window.print()}>
                  Print ID Card
                </Button>
              </div>
            </div>

            <form onSubmit={handleUploadStudentPhoto} className="flex flex-wrap items-center gap-2 pt-2 border-t">
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  if (f && f.size > 1024 * 1024) {
                    alert('Photo size must not exceed 1 MB');
                    e.target.value = '';
                    setPhotoFile(null);
                    return;
                  }
                  setPhotoFile(f);
                }}
                className="flex-1 text-xs"
              />
              <Button size="sm" type="submit" loading={uploadingPhoto} disabled={!photoFile}>
                Upload / Replace Photo
              </Button>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
}
