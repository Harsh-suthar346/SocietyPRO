import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import {
  Users, Plus, Search, Edit2, KeyRound,
  CheckCircle, XCircle, Building2, Phone, Mail
} from 'lucide-react';
import api from '../utils/api';
import toast from 'react-hot-toast';

function statusBadge(isActive) {
  return isActive
    ? <span className="badge badge-green">Active</span>
    : <span className="badge badge-gray">Inactive</span>;
}

function billBadge(status) {
  const map = { paid: 'badge-green', pending: 'badge-red', partial: 'badge-amber', waived: 'badge-gray' };
  return status ? <span className={`badge ${map[status] || 'badge-gray'}`}>{status}</span> : <span className="text-gray-300 dark:text-gray-600">—</span>;
}

const emptyForm = { name: '', email: '', phone: '', flat_number: '', password: '' };

export default function ResidentsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [editResident, setEditResident] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [editForm, setEditForm] = useState({});
  const [newPassword, setNewPassword] = useState('');

  const { data: residents = [], isLoading } = useQuery(
    'residents',
    () => api.get('/residents').then(r => r.data)
  );

  const filtered = residents.filter(r =>
    !search ||
    r.name?.toLowerCase().includes(search.toLowerCase()) ||
    r.email?.toLowerCase().includes(search.toLowerCase()) ||
    String(r.flat_number).includes(search)
  );

  const addMutation = useMutation(
    data => api.post('/residents', data),
    {
      onSuccess: () => {
        qc.invalidateQueries('residents');
        toast.success('Resident added successfully!');
        setShowAdd(false);
        setForm(emptyForm);
      },
      onError: err => toast.error(err.response?.data?.error || 'Failed to add resident'),
    }
  );

  const editMutation = useMutation(
    ({ id, data }) => api.patch(`/residents/${id}`, data),
    {
      onSuccess: () => {
        qc.invalidateQueries('residents');
        toast.success('Resident updated!');
        setEditResident(null);
      },
      onError: err => toast.error(err.response?.data?.error || 'Failed to update'),
    }
  );

  const toggleActiveMutation = useMutation(
    ({ id, is_active }) => api.patch(`/residents/${id}`, { is_active }),
    {
      onSuccess: (_, { is_active }) => {
        qc.invalidateQueries('residents');
        toast.success(is_active ? 'Resident activated' : 'Resident deactivated');
      },
      onError: err => toast.error(err.response?.data?.error || 'Failed'),
    }
  );

  const resetPasswordMutation = useMutation(
    ({ id, password }) => api.patch(`/residents/${id}/password`, { password }),
    {
      onSuccess: () => {
        toast.success('Password reset successfully!');
        setResetTarget(null);
        setNewPassword('');
      },
      onError: err => toast.error(err.response?.data?.error || 'Failed'),
    }
  );

  const handleAdd = e => {
    e.preventDefault();
    addMutation.mutate({ ...form, flat_number: parseInt(form.flat_number) });
  };

  const handleEdit = e => {
    e.preventDefault();
    editMutation.mutate({ id: editResident.id, data: editForm });
  };

  const openEdit = r => {
    setEditResident(r);
    setEditForm({ name: r.name, email: r.email, phone: r.phone || '' });
  };

  const stats = {
    total: residents.length,
    active: residents.filter(r => r.is_active).length,
    pending: residents.filter(r => r.bill_status === 'pending' || r.bill_status === 'partial').length,
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Residents</h1>
          <p className="text-sm text-gray-400 dark:text-gray-500 mt-0.5">Manage all residents — add, edit, deactivate, or reset passwords</p>
        </div>
        <button className="btn btn-primary text-sm" onClick={() => setShowAdd(true)}>
          <Plus size={14} /> Add Resident
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total Residents', value: stats.total, color: 'text-gray-900 dark:text-gray-100' },
          { label: 'Active', value: stats.active, color: 'text-green-700 dark:text-green-400' },
          { label: 'Pending Bills', value: stats.pending, color: 'text-red-600 dark:text-red-400' },
        ].map(({ label, value, color }) => (
          <div key={label} className="card p-4">
            <div className={`text-2xl font-bold ${color}`}>{value}</div>
            <div className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">{label}</div>
          </div>
        ))}
      </div>

      {/* Search */}
      <div className="relative">
        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          className="input pl-9"
          placeholder="Search by name, email, or flat number…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center gap-2">
          <Users size={16} className="text-brand-700" />
          <h2 className="font-semibold text-gray-800 dark:text-gray-200">All Residents</h2>
          <span className="badge badge-blue ml-auto">{filtered.length}</span>
        </div>
        {isLoading ? (
          <div className="p-10 text-center text-gray-400 dark:text-gray-500 text-sm">Loading residents…</div>
        ) : !filtered.length ? (
          <div className="p-10 text-center text-gray-400 dark:text-gray-500 text-sm">
            {search ? 'No residents match your search' : 'No residents added yet'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-gray-800/60 border-b border-gray-100 dark:border-gray-800">
                <tr>
                  {['Flat', 'Resident', 'Contact', 'Bill Status', 'Status', 'Actions'].map(h => (
                    <th key={h} className="th">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(r => (
                  <tr key={r.id} className="table-row">
                    <td className="td">
                      <div className="w-9 h-9 rounded-xl bg-brand-50 dark:bg-brand-950 flex items-center justify-center">
                        <span className="text-xs font-bold text-brand-700 dark:text-brand-400">{r.flat_number}</span>
                      </div>
                    </td>
                    <td className="td">
                      <div className="font-semibold text-gray-900 dark:text-gray-100">{r.name}</div>
                      <div className="text-xs text-gray-400 dark:text-gray-500">Floor {r.floor}</div>
                    </td>
                    <td className="td">
                      <div className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
                        <Mail size={11} /> {r.email}
                      </div>
                      {r.phone && (
                        <div className="flex items-center gap-1 text-xs text-gray-400 dark:text-gray-500 mt-0.5">
                          <Phone size={11} /> {r.phone}
                        </div>
                      )}
                    </td>
                    <td className="td">{billBadge(r.bill_status)}</td>
                    <td className="td">{statusBadge(r.is_active)}</td>
                    <td className="td">
                      <div className="flex items-center gap-1">
                        <button
                          className="btn btn-ghost py-1 px-2 text-xs"
                          onClick={() => openEdit(r)}
                          title="Edit"
                        >
                          <Edit2 size={12} />
                        </button>
                        <button
                          className="btn btn-ghost py-1 px-2 text-xs"
                          onClick={() => { setResetTarget(r); setNewPassword(''); }}
                          title="Reset password"
                        >
                          <KeyRound size={12} />
                        </button>
                        <button
                          className={`btn py-1 px-2 text-xs ${r.is_active ? 'btn-danger' : 'btn-secondary'}`}
                          onClick={() => toggleActiveMutation.mutate({ id: r.id, is_active: !r.is_active })}
                          title={r.is_active ? 'Deactivate' : 'Activate'}
                        >
                          {r.is_active ? <XCircle size={12} /> : <CheckCircle size={12} />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Resident Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-md p-6 border border-gray-100 dark:border-gray-800">
            <h2 className="font-bold text-gray-900 dark:text-gray-100 text-lg mb-1">Add New Resident</h2>
            <p className="text-xs text-gray-400 dark:text-gray-500 mb-5">The resident will be able to log in with these credentials</p>
            <form onSubmit={handleAdd} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Full Name *</label>
                  <input className="input" placeholder="Ravi Kumar" required value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} />
                </div>
                <div>
                  <label className="label">Flat Number *</label>
                  <input className="input" type="number" placeholder="302" min="101" max="504" required value={form.flat_number} onChange={e => setForm(p => ({ ...p, flat_number: e.target.value }))} />
                </div>
              </div>
              <div>
                <label className="label">Email Address *</label>
                <input className="input" type="email" placeholder="ravi@example.com" required value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Phone (optional)</label>
                  <input className="input" placeholder="9876543210" value={form.phone} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} />
                </div>
                <div>
                  <label className="label">Password *</label>
                  <input className="input" type="password" placeholder="Min 6 chars" required minLength={6} value={form.password} onChange={e => setForm(p => ({ ...p, password: e.target.value }))} />
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" className="btn btn-secondary flex-1 justify-center" onClick={() => { setShowAdd(false); setForm(emptyForm); }}>Cancel</button>
                <button type="submit" className="btn btn-primary flex-1 justify-center" disabled={addMutation.isLoading}>
                  {addMutation.isLoading ? 'Adding…' : 'Add Resident'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Resident Modal */}
      {editResident && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-sm p-6 border border-gray-100 dark:border-gray-800">
            <h2 className="font-bold text-gray-900 dark:text-gray-100 text-lg mb-5">Edit Resident — Flat {editResident.flat_number}</h2>
            <form onSubmit={handleEdit} className="space-y-4">
              <div><label className="label">Full Name</label><input className="input" value={editForm.name} onChange={e => setEditForm(p => ({ ...p, name: e.target.value }))} /></div>
              <div><label className="label">Email</label><input className="input" type="email" value={editForm.email} onChange={e => setEditForm(p => ({ ...p, email: e.target.value }))} /></div>
              <div><label className="label">Phone</label><input className="input" placeholder="9876543210" value={editForm.phone} onChange={e => setEditForm(p => ({ ...p, phone: e.target.value }))} /></div>
              <div className="flex gap-3 pt-2">
                <button type="button" className="btn btn-secondary flex-1 justify-center" onClick={() => setEditResident(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary flex-1 justify-center" disabled={editMutation.isLoading}>
                  {editMutation.isLoading ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-sm p-6 border border-gray-100 dark:border-gray-800">
            <h2 className="font-bold text-gray-900 dark:text-gray-100 text-lg mb-1">Reset Password</h2>
            <p className="text-xs text-gray-400 dark:text-gray-500 mb-5">Set a new password for <span className="font-semibold">{resetTarget.name}</span></p>
            <div className="space-y-4">
              <div>
                <label className="label">New Password</label>
                <input className="input" type="password" placeholder="Min 6 characters" minLength={6} value={newPassword} onChange={e => setNewPassword(e.target.value)} />
              </div>
              <div className="flex gap-3 pt-2">
                <button className="btn btn-secondary flex-1 justify-center" onClick={() => setResetTarget(null)}>Cancel</button>
                <button
                  className="btn btn-primary flex-1 justify-center"
                  disabled={newPassword.length < 6 || resetPasswordMutation.isLoading}
                  onClick={() => resetPasswordMutation.mutate({ id: resetTarget.id, password: newPassword })}
                >
                  {resetPasswordMutation.isLoading ? 'Resetting…' : 'Reset Password'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
