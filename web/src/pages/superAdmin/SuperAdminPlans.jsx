import React, { useState, useEffect } from 'react';
import { api } from '../../services/api.js';
import { Card, Button } from '../../components/Card.jsx';
import { Modal, Table } from '../../components/Modal.jsx';

export function SuperAdminPlans() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState(null);
  const [name, setName] = useState('');
  const [basePrice, setBasePrice] = useState('');
  const [offerPrice, setOfferPrice] = useState('');
  const [offerLabel, setOfferLabel] = useState('');
  const [durationDays, setDurationDays] = useState('365');
  const [isActive, setIsActive] = useState(true);
  const [features, setFeatures] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchPlans = async () => {
    try {
      const res = await api.get('/super-admin/plans?includeInactive=true');
      setPlans(res.data.data || []);
    } catch (err) {
      console.error('Failed to load plans', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlans();
  }, []);

  const openCreateModal = () => {
    setEditingPlan(null);
    setName('');
    setBasePrice('15999');
    setOfferPrice('9999');
    setOfferLabel('Early Bird');
    setDurationDays('365');
    setIsActive(true);
    setFeatures('Unlimited Students\nRazorpay Fee Collection\nAttendance & Exams\nParent & Teacher Apps');
    setModalOpen(true);
  };

  const openEditModal = (p) => {
    setEditingPlan(p);
    setName(p.name);
    setBasePrice(String(p.basePrice));
    setOfferPrice(p.offerPrice != null ? String(p.offerPrice) : '');
    setOfferLabel(p.offerLabel || '');
    setDurationDays(String(p.durationDays || 365));
    setIsActive(p.isActive !== false);
    setFeatures((p.features || []).join('\n'));
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    const payload = {
      name,
      basePrice: Number(basePrice),
      offerPrice: offerPrice !== '' ? Number(offerPrice) : null,
      offerLabel,
      durationDays: Number(durationDays),
      isActive,
      features: features.split('\n').map((f) => f.trim()).filter(Boolean),
    };

    try {
      if (editingPlan) {
        await api.put(`/super-admin/plans/${editingPlan.id || editingPlan._id}`, payload);
      } else {
        await api.post('/super-admin/plans', payload);
      }
      setModalOpen(false);
      fetchPlans();
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to save plan');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Subscription Plans & Pricing</h2>
          <p className="text-xs text-slate-500">Configure pricing tiers, duration, and early-bird offers live</p>
        </div>
        <Button onClick={openCreateModal} size="sm">+ Create Plan</Button>
      </div>

      <Card>
        <Table headers={['Plan Name', 'Base Price', 'Offer Price', 'Duration', 'Effective Price', 'Actions']}>
          {plans.map((p) => {
            const id = p.id || p._id;
            return (
              <tr key={id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <div className="font-semibold text-slate-900">{p.name}</div>
                  <div className="text-xs text-slate-400">{p.offerLabel || 'Standard'}</div>
                </td>
                <td className="px-4 py-3 font-semibold text-slate-700">₹{p.basePrice}</td>
                <td className="px-4 py-3 font-bold text-emerald-600">
                  {p.offerPrice != null ? `₹${p.offerPrice}` : '—'}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">{p.durationDays} days</td>
                <td className="px-4 py-3 font-bold text-slate-900">₹{p.effectivePrice ?? p.basePrice}</td>
                <td className="px-4 py-3 text-xs">
                  <button
                    onClick={() => openEditModal(p)}
                    className="text-primary-600 hover:underline font-medium"
                  >
                    Edit
                  </button>
                </td>
              </tr>
            );
          })}
        </Table>
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingPlan ? 'Edit Plan' : 'Create New Plan'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Plan Name *</label>
              <input type="text" required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Duration (Days) *</label>
              <input type="number" min="1" required value={durationDays} onChange={(e) => setDurationDays(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Base Price (INR) *</label>
              <input type="number" min="0" required value={basePrice} onChange={(e) => setBasePrice(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Offer Price (INR)</label>
              <input type="number" min="0" value={offerPrice} onChange={(e) => setOfferPrice(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Offer Label</label>
              <input type="text" value={offerLabel} onChange={(e) => setOfferLabel(e.target.value)} placeholder="Early Bird" className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Features (one per line)</label>
            <textarea rows={4} value={features} onChange={(e) => setFeatures(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
          </div>

          <div className="flex items-center gap-2">
            <input type="checkbox" id="planActive" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            <label htmlFor="planActive" className="text-xs font-medium text-slate-700">Plan is active for new signups</label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" type="button" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button size="sm" loading={submitting} type="submit">Save Plan</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
