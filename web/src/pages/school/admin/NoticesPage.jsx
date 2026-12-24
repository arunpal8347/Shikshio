import React, { useState, useEffect } from 'react';
import { api } from '../../../services/api.js';
import { Card, Button } from '../../../components/Card.jsx';
import { Modal, Table } from '../../../components/Modal.jsx';

export function NoticesPage() {
  const [notices, setNotices] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modal
  const [addModal, setAddModal] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [priority, setPriority] = useState('normal');
  const [targetRole, setTargetRole] = useState('all');
  const [submitting, setSubmitting] = useState(false);

  const fetchNotices = async () => {
    try {
      const res = await api.get('/notices');
      setNotices(res.data.data || []);
    } catch (err) {
      console.error('Failed to load notices', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotices();
  }, []);

  const handleCreateNotice = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/notices', {
        title,
        content,
        priority,
        targetRoles: [targetRole],
      });
      setAddModal(false);
      setTitle('');
      setContent('');
      setPriority('normal');
      setTargetRole('all');
      fetchNotices();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to publish notice');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this announcement?')) return;
    try {
      await api.delete(`/notices/${id}`);
      fetchNotices();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to delete notice');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Notice Board & Announcements</h2>
          <p className="text-xs text-slate-500">Publish school circulars to students, parents, faculty, or the entire school</p>
        </div>
        <Button size="sm" onClick={() => setAddModal(true)}>+ Publish Notice</Button>
      </div>

      <Card>
        <Table headers={['Date', 'Title & Content', 'Audience', 'Priority', 'Actions']}>
          {notices.map((n) => (
            <tr key={n._id} className="hover:bg-slate-50">
              <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                {new Date(n.publishedAt || n.createdAt).toLocaleDateString()}
              </td>
              <td className="px-4 py-3 max-w-md">
                <div className="font-semibold text-xs text-slate-900">{n.title}</div>
                <div className="text-xs text-slate-600 line-clamp-2 mt-0.5">{n.content}</div>
              </td>
              <td className="px-4 py-3 text-xs font-mono text-slate-600">
                {(n.targetRoles || []).join(', ') || 'All'}
              </td>
              <td className="px-4 py-3">
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                  n.priority === 'urgent' ? 'bg-rose-100 text-rose-800' :
                  n.priority === 'high' ? 'bg-amber-100 text-amber-800' :
                  'bg-blue-100 text-blue-800'
                }`}>
                  {n.priority || 'Normal'}
                </span>
              </td>
              <td className="px-4 py-3 text-xs">
                <button
                  onClick={() => handleDelete(n._id)}
                  className="text-rose-600 hover:underline font-medium"
                >
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      <Modal isOpen={addModal} onClose={() => setAddModal(false)} title="Publish Notice">
        <form onSubmit={handleCreateNotice} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Title *</label>
            <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Parent-Teacher Meeting" className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Target Audience</label>
              <select value={targetRole} onChange={(e) => setTargetRole(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                <option value="all">Entire School (All)</option>
                <option value="student">Students Only</option>
                <option value="parent">Parents Only</option>
                <option value="teacher">Teachers Only</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
              <select value={priority} onChange={(e) => setPriority(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg">
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notice Content *</label>
            <textarea rows={4} required value={content} onChange={(e) => setContent(e.target.value)} placeholder="Enter details..." className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setAddModal(false)}>Cancel</Button>
            <Button size="sm" loading={submitting} type="submit">Publish</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
