import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { UserPlus, LogIn, LogOut, XCircle, Clock } from 'lucide-react';
import api from '../utils/api';
import toast from 'react-hot-toast';

export default function GuardPortalPage() {
  const qc = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ flat_id: '', visitor_name: '', visitor_phone: '', purpose: '', status: 'in' });

  // Get flats for dropdown
  const { data: flats } = useQuery('flats-list', () => api.get('/flats').then(r => r.data));
  
  // Get visitors
  const { data: visitors, isLoading } = useQuery('visitors', () => api.get('/visitors').then(r => r.data));

  const addMutation = useMutation(
    newVisitor => api.post('/visitors', newVisitor),
    {
      onSuccess: () => {
        toast.success('Visitor logged successfully');
        qc.invalidateQueries('visitors');
        setShowAdd(false);
        setForm({ flat_id: '', visitor_name: '', visitor_phone: '', purpose: '', status: 'in' });
      },
      onError: err => toast.error(err.response?.data?.error || 'Failed to add visitor')
    }
  );

  const statusMutation = useMutation(
    ({ id, status }) => api.put(`/visitors/${id}/status`, { status }),
    {
      onSuccess: () => {
        toast.success('Visitor status updated');
        qc.invalidateQueries('visitors');
      },
      onError: err => toast.error('Failed to update status')
    }
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!form.flat_id || !form.visitor_name) return toast.error('Flat and Name are required');
    addMutation.mutate({ ...form, flat_id: parseInt(form.flat_id) });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Security Gate Portal</h1>
          <p className="text-sm text-gray-400 dark:text-gray-500 mt-0.5">Manage visitors and entry/exit logs</p>
        </div>
        <button className="btn btn-primary text-sm" onClick={() => setShowAdd(true)}>
          <UserPlus size={16} /> Log New Visitor
        </button>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Expected Today', value: visitors?.filter(v => v.status === 'expected').length || 0, color: 'text-blue-600', bg: 'bg-blue-50 dark:bg-blue-900/20' },
          { label: 'Currently Inside', value: visitors?.filter(v => v.status === 'in').length || 0, color: 'text-orange-600', bg: 'bg-orange-50 dark:bg-orange-900/20' },
          { label: 'Departed Today', value: visitors?.filter(v => v.status === 'out' && new Date(v.created_at).toDateString() === new Date().toDateString()).length || 0, color: 'text-green-600', bg: 'bg-green-50 dark:bg-green-900/20' },
          { label: 'Rejected/Denied', value: visitors?.filter(v => v.status === 'rejected' && new Date(v.created_at).toDateString() === new Date().toDateString()).length || 0, color: 'text-red-600', bg: 'bg-red-50 dark:bg-red-900/20' }
        ].map((s,i) => (
          <div key={i} className={`p-4 rounded-xl border border-gray-100 dark:border-gray-800 ${s.bg}`}>
            <div className="text-sm text-gray-500 dark:text-gray-400">{s.label}</div>
            <div className={`text-2xl font-bold mt-1 ${s.color}`}>{s.value}</div>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800">
          <h2 className="font-semibold text-gray-800 dark:text-gray-200">Visitor Log</h2>
        </div>
        
        {isLoading ? (
          <div className="p-8 text-center text-gray-400 dark:text-gray-500">Loading log...</div>
        ) : !visitors?.length ? (
          <div className="p-8 text-center text-gray-400 dark:text-gray-500">No visitors logged today.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-gray-800/60 border-b border-gray-100 dark:border-gray-800">
                <tr>
                  <th className="th">Status</th>
                  <th className="th">Visitor</th>
                  <th className="th">Flat</th>
                  <th className="th">Purpose</th>
                  <th className="th">Entry Time</th>
                  <th className="th">Exit Time</th>
                  <th className="th">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visitors.map(v => (
                  <tr key={v.id} className="table-row">
                    <td className="td">
                      {v.status === 'in' && <span className="badge badge-orange animate-pulse">INSIDE</span>}
                      {v.status === 'expected' && <span className="badge badge-blue">EXPECTED</span>}
                      {v.status === 'out' && <span className="badge badge-green">DEPARTED</span>}
                      {v.status === 'rejected' && <span className="badge badge-red">DENIED</span>}
                    </td>
                    <td className="td">
                      <div className="font-medium text-gray-900 dark:text-gray-100">{v.visitor_name}</div>
                      <div className="text-xs text-gray-400">{v.visitor_phone || 'No phone'}</div>
                    </td>
                    <td className="td font-bold text-gray-700 dark:text-gray-300">{v.flat_number}</td>
                    <td className="td text-gray-600 dark:text-gray-400">{v.purpose || '—'}</td>
                    <td className="td text-xs text-gray-500">
                      {v.entry_time ? new Date(v.entry_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : '—'}
                    </td>
                    <td className="td text-xs text-gray-500">
                      {v.exit_time ? new Date(v.exit_time).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : '—'}
                    </td>
                    <td className="td">
                      {v.status === 'expected' && (
                        <div className="flex gap-1">
                          <button onClick={() => statusMutation.mutate({ id: v.id, status: 'in' })} className="btn btn-ghost text-green-600 py-1 px-2 text-xs hover:bg-green-50" title="Mark Entered">
                            <LogIn size={14} /> In
                          </button>
                          <button onClick={() => statusMutation.mutate({ id: v.id, status: 'rejected' })} className="btn btn-ghost text-red-600 py-1 px-2 text-xs hover:bg-red-50" title="Deny Entry">
                            <XCircle size={14} /> Deny
                          </button>
                        </div>
                      )}
                      {v.status === 'in' && (
                        <button onClick={() => statusMutation.mutate({ id: v.id, status: 'out' })} className="btn btn-ghost text-orange-600 py-1 px-2 text-xs hover:bg-orange-50" title="Mark Exited">
                          <LogOut size={14} /> Mark Out
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Visitor Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl p-6 w-full max-w-md border border-gray-100 dark:border-gray-800">
            <h2 className="font-bold text-gray-900 dark:text-gray-100 text-lg mb-4 flex items-center gap-2">
              <UserPlus size={18} className="text-brand-600" /> Log Visitor
            </h2>
            
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Flat Destination</label>
                  <select className="input" required value={form.flat_id} onChange={e => setForm({...form, flat_id: e.target.value})}>
                    <option value="">Select flat...</option>
                    {flats?.map(f => <option key={f.id} value={f.id}>Flat {f.flat_number}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Status</label>
                  <select className="input" value={form.status} onChange={e => setForm({...form, status: e.target.value})}>
                    <option value="in">Let In (Inside)</option>
                    <option value="expected">Expected Later</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="label">Visitor Name</label>
                <input type="text" className="input" required placeholder="e.g. Amazon Delivery" value={form.visitor_name} onChange={e => setForm({...form, visitor_name: e.target.value})} />
              </div>
              
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Phone (Optional)</label>
                  <input type="text" className="input" placeholder="Phone number" value={form.visitor_phone} onChange={e => setForm({...form, visitor_phone: e.target.value})} />
                </div>
                <div>
                  <label className="label">Purpose (Optional)</label>
                  <input type="text" className="input" placeholder="e.g. Delivery, Guest" value={form.purpose} onChange={e => setForm({...form, purpose: e.target.value})} />
                </div>
              </div>

              <div className="flex gap-3 justify-end mt-6 pt-2">
                <button type="button" className="btn btn-ghost" onClick={() => setShowAdd(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={addMutation.isLoading}>
                  {addMutation.isLoading ? 'Logging...' : 'Log Visitor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
