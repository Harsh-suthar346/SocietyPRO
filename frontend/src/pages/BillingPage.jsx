import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { Plus, Trash2, Zap, FileText } from 'lucide-react';
import api from '../utils/api';
import toast from 'react-hot-toast';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const now = new Date();

function statusBadge(status) {
  const m = { paid:'badge-green', pending:'badge-red', partial:'badge-amber', waived:'badge-gray' };
  return <span className={`badge ${m[status]||'badge-gray'}`}>{status}</span>;
}

export default function BillingPage() {
  const qc = useQueryClient();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year,  setYear]  = useState(now.getFullYear());
  const [showGenModal,  setShowGenModal]  = useState(false);
  const [showLevyModal, setShowLevyModal] = useState(false);
  const [genForm, setGenForm] = useState({ base_amount: 4500, due_date: '' });
  const [levyForm, setLevyForm] = useState({ name: '', amount: '', scope: 'all', scope_value: '' });

  const { data: cycles } = useQuery('cycles', () => api.get('/billing/cycles').then(r => r.data));
  const currentCycle = cycles?.find(c => c.month === month && c.year === year);

  const { data: bills, isLoading } = useQuery(
    ['bills', currentCycle?.id],
    () => currentCycle ? api.get(`/billing/${currentCycle.id}/bills`).then(r => r.data) : Promise.resolve([]),
    { enabled: !!currentCycle }
  );

  const { data: levies } = useQuery(
    ['levies', currentCycle?.id],
    () => currentCycle ? api.get(`/billing/levies/${currentCycle.id}`).then(r => r.data) : Promise.resolve([]),
    { enabled: !!currentCycle }
  );

  const generateMutation = useMutation(
    data => api.post('/billing/generate', data),
    {
      onSuccess: () => { qc.invalidateQueries('cycles'); qc.invalidateQueries(['bills']); toast.success('Bills generated for all 20 flats!'); setShowGenModal(false); },
      onError: err => toast.error(err.response?.data?.error || 'Failed'),
    }
  );

  const addLevyMutation = useMutation(
    data => api.post('/billing/levies', data),
    {
      onSuccess: () => { qc.invalidateQueries(['levies']); toast.success('Levy added!'); setShowLevyModal(false); setLevyForm({ name:'', amount:'', scope:'all', scope_value:'' }); },
      onError: err => toast.error(err.response?.data?.error || 'Failed'),
    }
  );

  const deleteLevyMutation = useMutation(
    id => api.delete(`/billing/levies/${id}`),
    { onSuccess: () => { qc.invalidateQueries(['levies']); toast.success('Levy removed'); } }
  );

  const handleGenerate = e => {
    e.preventDefault();
    generateMutation.mutate({ month, year, ...genForm, base_amount: parseFloat(genForm.base_amount) });
  };

  const handleAddLevy = e => {
    e.preventDefault();
    addLevyMutation.mutate({
      billing_cycle_id: currentCycle?.id,
      ...levyForm,
      amount: parseFloat(levyForm.amount),
      scope_value: levyForm.scope_value ? parseInt(levyForm.scope_value) : null,
    });
  };

  const totalLevy = (levies || []).reduce((s, l) => s + parseFloat(l.amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Billing Engine</h1>
          <p className="text-sm text-gray-400 mt-0.5">Generate bills and manage special levies</p>
        </div>
        <div className="flex items-center gap-2">
          <select className="input !w-auto text-sm py-2" value={month} onChange={e => setMonth(+e.target.value)}>
            {MONTHS.map((m,i) => <option key={i} value={i+1}>{m}</option>)}
          </select>
          <select className="input !w-auto text-sm py-2" value={year} onChange={e => setYear(+e.target.value)}>
            {[2024,2025,2026].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          {currentCycle && <button className="btn btn-secondary text-sm" onClick={() => setShowLevyModal(true)}><Plus size={14} />Add Levy</button>}
          <button className="btn btn-primary text-sm" onClick={() => setShowGenModal(true)}>
            <Zap size={14} />{currentCycle ? 'Regenerate' : 'Generate Bills'}
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="card p-4">
          <div className="text-xs text-gray-400 mb-1">Base Maintenance</div>
          <div className="text-2xl font-bold text-gray-900">₹{parseFloat(currentCycle?.base_amount||4500).toLocaleString('en-IN')}</div>
          <div className="text-xs text-gray-400 mt-0.5">per flat/month</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-gray-400 mb-1">Total Levies (this cycle)</div>
          <div className="text-2xl font-bold text-amber-600">₹{totalLevy.toLocaleString('en-IN')}</div>
          <div className="text-xs text-gray-400 mt-0.5">{(levies||[]).length} special charge(s)</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-gray-400 mb-1">Total Demand</div>
          <div className="text-2xl font-bold text-brand-700">₹{(bills||[]).reduce((s,b) => s+parseFloat(b.total_amount||0),0).toLocaleString('en-IN')}</div>
          <div className="text-xs text-gray-400 mt-0.5">{(bills||[]).length} bills</div>
        </div>
      </div>

      {/* Levies */}
      {(levies||[]).length > 0 && (
        <div className="card p-4">
          <h2 className="font-semibold text-gray-800 text-sm mb-3">Special Levies — {MONTHS[month-1]} {year}</h2>
          <div className="space-y-2">
            {levies.map(l => (
              <div key={l.id} className="flex items-center justify-between bg-amber-50 rounded-xl px-4 py-2.5 border border-amber-100">
                <div>
                  <span className="font-medium text-sm text-gray-800">{l.name}</span>
                  <span className="ml-2 text-xs text-amber-600">({l.scope === 'all' ? 'All flats' : l.scope === 'floor' ? `Floor ${l.scope_value}` : `Flat ${l.scope_value}`})</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-bold text-amber-700">₹{parseFloat(l.amount).toLocaleString('en-IN')}</span>
                  <button onClick={() => deleteLevyMutation.mutate(l.id)} className="text-gray-400 hover:text-red-500 transition-colors">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bills table */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-50 flex items-center justify-between">
          <h2 className="font-semibold text-gray-800">All Bills — {MONTHS[month-1]} {year}</h2>
          {!currentCycle && <span className="text-sm text-gray-400">No billing cycle generated yet</span>}
        </div>
        {isLoading ? (
          <div className="p-8 text-center text-gray-400 text-sm">Loading bills…</div>
        ) : !bills?.length ? (
          <div className="p-10 text-center">
            <FileText size={32} className="mx-auto text-gray-200 mb-3" />
            <p className="text-gray-400 text-sm">Generate bills to see them here</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  {['Flat','Resident','Base','Levy','Total','Paid','Status'].map(h => (
                    <th key={h} className="th">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {bills.map(b => (
                  <tr key={b.id} className="table-row">
                    <td className="td font-bold text-gray-900">{b.flat_number}</td>
                    <td className="td text-gray-600">{b.resident_name || <span className="text-gray-300">—</span>}</td>
                    <td className="td">₹{parseFloat(b.base_amount).toLocaleString('en-IN')}</td>
                    <td className="td text-amber-600">{parseFloat(b.levy_amount) > 0 ? `₹${parseFloat(b.levy_amount).toLocaleString('en-IN')}` : '—'}</td>
                    <td className="td font-semibold text-gray-900">₹{parseFloat(b.total_amount).toLocaleString('en-IN')}</td>
                    <td className="td text-green-700">₹{parseFloat(b.paid_amount||0).toLocaleString('en-IN')}</td>
                    <td className="td">{statusBadge(b.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Generate Modal */}
      {showGenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6">
            <h2 className="font-bold text-gray-900 text-lg mb-4">Generate Bills — {MONTHS[month-1]} {year}</h2>
            <form onSubmit={handleGenerate} className="space-y-4">
              <div><label className="label">Base Amount (₹)</label><input className="input" type="number" min="1" value={genForm.base_amount} onChange={e => setGenForm(p=>({...p,base_amount:e.target.value}))} required /></div>
              <div><label className="label">Due Date</label><input className="input" type="date" value={genForm.due_date} onChange={e => setGenForm(p=>({...p,due_date:e.target.value}))} required /></div>
              <div className="flex gap-3 pt-2">
                <button type="button" className="btn btn-secondary flex-1 justify-center" onClick={() => setShowGenModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary flex-1 justify-center" disabled={generateMutation.isLoading}>
                  {generateMutation.isLoading ? 'Generating…' : 'Generate 20 Bills'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Levy Modal */}
      {showLevyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6">
            <h2 className="font-bold text-gray-900 text-lg mb-4">Add Special Levy</h2>
            <form onSubmit={handleAddLevy} className="space-y-4">
              <div><label className="label">Levy Name</label><input className="input" placeholder="e.g. Festival Fund" required value={levyForm.name} onChange={e => setLevyForm(p=>({...p,name:e.target.value}))} /></div>
              <div><label className="label">Amount (₹)</label><input className="input" type="number" min="1" required value={levyForm.amount} onChange={e => setLevyForm(p=>({...p,amount:e.target.value}))} /></div>
              <div><label className="label">Apply To</label>
                <select className="input" value={levyForm.scope} onChange={e => setLevyForm(p=>({...p,scope:e.target.value,scope_value:''}))}>
                  <option value="all">All Flats</option>
                  <option value="floor">Specific Floor</option>
                  <option value="flat">Specific Flat</option>
                </select>
              </div>
              {levyForm.scope !== 'all' && (
                <div><label className="label">{levyForm.scope === 'floor' ? 'Floor Number (1-5)' : 'Flat Number (e.g. 302)'}</label>
                  <input className="input" type="number" required value={levyForm.scope_value} onChange={e => setLevyForm(p=>({...p,scope_value:e.target.value}))} />
                </div>
              )}
              <div className="flex gap-3 pt-2">
                <button type="button" className="btn btn-secondary flex-1 justify-center" onClick={() => setShowLevyModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary flex-1 justify-center" disabled={addLevyMutation.isLoading}>Add Levy</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
