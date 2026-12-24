import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../../../services/api.js';
import { Card, Button } from '../../../components/Card.jsx';
import { Modal, Table } from '../../../components/Modal.jsx';

const EMPTY_TEACHER = {
  employeeId: '',
  name: '',
  mobile: '',
  email: '',
  dob: '',
  gender: 'female',
  qualification: '',
  address: '',
  joiningDate: new Date().toISOString().slice(0, 10),
  classes: [],
  sections: [],
  subjects: [],
};

export function TeachersPage() {
  const [teachers, setTeachers] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [showInactive, setShowInactive] = useState(false);

  const [formModal, setFormModal] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState(null);
  const [form, setForm] = useState(EMPTY_TEACHER);
  const [submitting, setSubmitting] = useState(false);

  const fetchTeachers = useCallback(async () => {
    try {
      const [resTch, resCls, resSec, resSub] = await Promise.all([
        api.get(`/teachers?status=${showInactive ? 'inactive' : 'active'}&limit=100`),
        api.get('/academics/classes'),
        api.get('/academics/sections'),
        api.get('/academics/subjects'),
      ]);
      setTeachers(Array.isArray(resTch.data.data) ? resTch.data.data : resTch.data.data?.teachers || []);
      setClasses(resCls.data.data || []);
      setSections(resSec.data.data || []);
      setSubjects(resSub.data.data || []);
    } catch (err) {
      console.error('Failed to load teachers', err);
    }
  }, [showInactive]);

  useEffect(() => {
    fetchTeachers();
  }, [fetchTeachers]);

  const openAddModal = async () => {
    setEditingTeacher(null);
    let nextEmp = '';
    try {
      const res = await api.get('/teachers/next-employee-id');
      nextEmp = res.data.data?.nextEmployeeId || '';
    } catch {
      nextEmp = '';
    }
    setForm({ ...EMPTY_TEACHER, employeeId: nextEmp });
    setFormModal(true);
  };

  const openEditModal = (t) => {
    setEditingTeacher(t);
    setForm({
      employeeId: t.employeeId || '',
      name: t.name || '',
      mobile: t.mobile || '',
      email: t.email || '',
      dob: t.dob ? new Date(t.dob).toISOString().slice(0, 10) : '',
      gender: t.gender || 'female',
      qualification: t.qualification || '',
      address: t.address || '',
      joiningDate: t.joiningDate ? new Date(t.joiningDate).toISOString().slice(0, 10) : '',
      classes: (t.classes || []).map((c) => c._id || c),
      sections: (t.sections || []).map((s) => s._id || s),
      subjects: (t.subjects || []).map((sub) => sub._id || sub),
    });
    setFormModal(true);
  };

  const toggleMulti = (field, id) => {
    setForm((prev) => {
      const list = prev[field] || [];
      return {
        ...prev,
        [field]: list.includes(id) ? list.filter((x) => x !== id) : [...list, id],
      };
    });
  };

  const handleSaveTeacher = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        employeeId: form.employeeId.trim(),
        mobile: form.mobile.trim(),
        email: form.email.trim(),
        dob: form.dob,
        gender: form.gender,
        qualification: form.qualification.trim(),
        address: form.address.trim(),
        joiningDate: form.joiningDate || undefined,
        classes: form.classes,
        sections: form.sections,
        subjects: form.subjects,
      };
      if (!payload.email) delete payload.email;

      if (editingTeacher) {
        await api.put(`/teachers/${editingTeacher._id}`, payload);
        alert('Teacher profile updated successfully!');
      } else {
        const res = await api.post('/teachers', payload);
        alert(`Teacher added!\nEmployee ID: ${res.data.data.teacher?.employeeId}\nLogin ID: ${res.data.data.credentials?.loginId}\nRule: ${res.data.data.credentials?.passwordRule}`);
      }
      setFormModal(false);
      setEditingTeacher(null);
      setForm(EMPTY_TEACHER);
      fetchTeachers();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save teacher');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (t) => {
    if (!window.confirm(`Reset password for ${t.name} to default (FIRSTNAME + DDMMYYYY)?`)) return;
    try {
      const res = await api.post(`/users/${t.userId}/reset-password`);
      alert(`Password reset! Login ID: ${res.data.data.loginId}`);
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to reset password');
    }
  };

  const handleMarkOut = async (t) => {
    const reason = window.prompt(`Reason for marking out ${t.name}:`, 'resigned');
    if (!reason) return;
    try {
      await api.post(`/teachers/${t._id}/mark-out`, { reason });
      fetchTeachers();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to mark out teacher');
    }
  };

  const handleReactivate = async (t) => {
    if (!window.confirm(`Reactivate teacher ${t.name}?`)) return;
    try {
      await api.post(`/teachers/${t._id}/reactivate`, {});
      fetchTeachers();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to reactivate teacher');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Faculty & Staff</h2>
          <p className="text-xs text-slate-500">Auto employee IDs, full teacher profiles, edits, class assignments & mark-out</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowInactive(!showInactive)}>
            {showInactive ? 'Show Active' : 'Show Inactive'}
          </Button>
          <Button size="sm" onClick={openAddModal}>+ Add Teacher</Button>
        </div>
      </div>

      <Card>
        <Table headers={['Name & Employee ID', 'Mobile (Login ID)', 'Qualification & Address', 'Assigned Classes', 'Status', 'Actions']}>
          {teachers.map((t) => (
            <tr key={t._id} className="hover:bg-slate-50">
              <td className="px-4 py-3">
                <div className="font-semibold text-slate-900 text-xs">{t.name}</div>
                <div className="text-[11px] text-slate-400">ID: {t.employeeId || 'N/A'} • {t.email || 'No email'}</div>
              </td>
              <td className="px-4 py-3 font-mono text-xs text-slate-600">{t.mobile}</td>
              <td className="px-4 py-3 text-xs text-slate-500 max-w-xs">
                <div>{t.qualification || '—'}</div>
                <div className="text-[11px] text-slate-400 truncate">{t.address || 'No address'}</div>
              </td>
              <td className="px-4 py-3 text-xs text-slate-600">
                {(t.classes || []).map((c) => c.name || c).join(', ') || 'None'}
              </td>
              <td className="px-4 py-3">
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                  t.status === 'active' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                }`}>
                  {t.status}
                </span>
              </td>
              <td className="px-4 py-3 text-xs space-x-2 whitespace-nowrap">
                {t.status === 'active' ? (
                  <>
                    <button onClick={() => openEditModal(t)} className="text-indigo-600 hover:underline font-medium">
                      Edit
                    </button>
                    <button onClick={() => handleResetPassword(t)} className="text-primary-600 hover:underline font-medium">
                      Reset Pwd
                    </button>
                    <button onClick={() => handleMarkOut(t)} className="text-rose-600 hover:underline font-medium">
                      Mark Out
                    </button>
                  </>
                ) : (
                  <button onClick={() => handleReactivate(t)} className="text-emerald-600 hover:underline font-medium">
                    Reactivate
                  </button>
                )}
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      <Modal
        isOpen={formModal}
        onClose={() => { setFormModal(false); setEditingTeacher(null); }}
        title={editingTeacher ? `Edit Teacher: ${editingTeacher.name}` : 'Add Teacher / Faculty'}
      >
        <form onSubmit={handleSaveTeacher} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
              <input type="text" required value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Employee ID (Auto)</label>
              <input type="text" value={form.employeeId} onChange={(e) => setForm((p) => ({ ...p, employeeId: e.target.value }))} placeholder="TCH-001" className="w-full px-3 py-2 text-sm border rounded-lg font-mono bg-slate-50" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mobile (10 digits) *</label>
              <input type="tel" required pattern="\d{10}" value={form.mobile} onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Date of Birth *</label>
              <input type="date" required value={form.dob} onChange={(e) => setForm((p) => ({ ...p, dob: e.target.value }))} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Gender</label>
              <select value={form.gender} onChange={(e) => setForm((p) => ({ ...p, gender: e.target.value }))} className="w-full px-3 py-2 text-sm border rounded-lg">
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email (Optional)</label>
              <input type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Qualification</label>
              <input type="text" value={form.qualification} onChange={(e) => setForm((p) => ({ ...p, qualification: e.target.value }))} placeholder="M.Sc, B.Ed" className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Joining Date</label>
              <input type="date" value={form.joiningDate} onChange={(e) => setForm((p) => ({ ...p, joiningDate: e.target.value }))} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
            <input type="text" value={form.address} onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))} placeholder="Residential address" className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
            <div>
              <div className="font-semibold text-slate-700 mb-1">Assigned Classes</div>
              <div className="max-h-24 overflow-y-auto border rounded p-2 space-y-1">
                {classes.map((c) => (
                  <label key={c._id} className="flex items-center gap-1.5">
                    <input type="checkbox" checked={form.classes.includes(c._id)} onChange={() => toggleMulti('classes', c._id)} />
                    <span>{c.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-700 mb-1">Assigned Sections</div>
              <div className="max-h-24 overflow-y-auto border rounded p-2 space-y-1">
                {sections.map((s) => (
                  <label key={s._id} className="flex items-center gap-1.5">
                    <input type="checkbox" checked={form.sections.includes(s._id)} onChange={() => toggleMulti('sections', s._id)} />
                    <span>{s.classId?.name || ''} - {s.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <div className="font-semibold text-slate-700 mb-1">Subjects</div>
              <div className="max-h-24 overflow-y-auto border rounded p-2 space-y-1">
                {subjects.map((sub) => (
                  <label key={sub._id} className="flex items-center gap-1.5">
                    <input type="checkbox" checked={form.subjects.includes(sub._id)} onChange={() => toggleMulti('subjects', sub._id)} />
                    <span>{sub.name}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setFormModal(false)}>Cancel</Button>
            <Button size="sm" loading={submitting} type="submit">
              {editingTeacher ? 'Save Changes' : 'Create Teacher'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
