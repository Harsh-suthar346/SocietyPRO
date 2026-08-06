import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { Plus, Download, Check, X } from 'lucide-react';
import api from '../utils/api';
import toast from 'react-hot-toast';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const now = new Date();
const modeColors = { upi:'badge-blue', cash:'badge-gray', cheque:'badge-gray', neft:'badge-blue', rtgs:'badge-blue', razorpay:'badge-blue' };

export default function PaymentsPage() {
  const qc = useQueryClient();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year,  setYear]  = useState(now.getFullYear());
  const [showCash, setShowCash] = useState(false);
  const [cashForm, setCashForm] = useState({ bill_flat: '', month_sel: now.getMonth()+1, year_sel: now.getFullYear(), amount: 4500, mode: 'cash', reference_no: '' });

  const { data: payments, isLoading } = useQuery(
    ['payments', month, year],
    () => api.get(`/payments?month=${month}&year=${year}`).then(r => r.data)
  );

  const { data: cycles } = useQuery('cycles', () => api.get('/billing/cycles').then(r => r.data));

  const cashMutation = useMutation(
    async form => {
      // Find bill_id from flat_number + cycle
      const cycle = cycles?.find(c => c.month === +form.month_sel && c.year === +form.year_sel);
      if (!cycle) throw new Error('Generate bills for that month first');
      const { data: bills } = await api.get(`/billing/${cycle.id}/bills`);
      const bill = bills.find(b => b.flat_number === +form.bill_flat);
      if (!bill) throw new Error('Flat not found in that billing cycle');
      return api.post('/payments/cash', { bill_id: bill.id, amount: +form.amount, mode: form.mode, reference_no: form.reference_no || undefined });
    },
    {
      onSuccess: () => { qc.invalidateQueries('payments'); toast.success('Payment recorded & receipt generated!'); setShowCash(false); },
      onError: err => toast.error(err.response?.data?.error || err.message || 'Failed'),
    }
  );

  const verifyMutation = useMutation(
    async (paymentId) => api.post(`/payments/${paymentId}/verify`),
    {
      onSuccess: () => { qc.invalidateQueries('payments'); toast.success('Payment verified & receipt generated!'); },
      onError: err => toast.error(err.response?.data?.error || 'Failed to verify payment'),
    }
  );

  const rejectMutation = useMutation(
    async (paymentId) => api.post(`/payments/${paymentId}/reject`),
    {
      onSuccess: () => { qc.invalidateQueries('payments'); toast.success('Payment rejected'); },
      onError: err => toast.error(err.response?.data?.error || 'Failed to reject payment'),
    }
  );

  const downloadReceipt = async (receiptId, serial) => {
    try {
      const res = await api.get(`/receipts/${receiptId}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a'); a.href = url; a.download = `${serial}.pdf`; a.click();
      URL.revokeObjectURL(url);
    } catch { toast.error('Receipt file not found'); }
  };

  const flatOptions = [];
  for (let f = 1; f <= 5; f++) for (let u = 1; u <= 4; u++) flatOptions.push(f*100+u);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Payments</h1>
          <p className="text-sm text-gray-400 dark:text-gray-500 mt-0.5">All transactions and verifications</p>
        </div>
        <div className="flex items-center gap-2">
          <select className="input !w-auto text-sm py-2" value={month} onChange={e => setMonth(+e.target.value)}>
            {MONTHS.map((m,i) => <option key={i} value={i+1}>{m}</option>)}
          </select>
          <select className="input !w-auto text-sm py-2" value={year} onChange={e => setYear(+e.target.value)}>
            {[2024,2025,2026].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <button className="btn btn-primary text-sm" onClick={() => setShowCash(true)}><Plus size={14} />Record Offline</button>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800">
          <h2 className="font-semibold text-gray-800 dark:text-gray-200">
            Transactions — {MONTHS[month-1]} {year}
            <span className="ml-2 badge badge-gray">{payments?.length || 0}</span>
          </h2>
        </div>
        {isLoading ? (
          <div className="p-8 text-center text-gray-400 dark:text-gray-500 text-sm">Loading…</div>
        ) : !payments?.length ? (
          <div className="p-10 text-center text-gray-400 dark:text-gray-500 text-sm">No payments recorded for this period</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-gray-800/60 border-b border-gray-100 dark:border-gray-800">
                <tr>{['Receipt #','Flat','Resident','Date','Amount','Mode','Status','Action'].map(h=><th key={h} className="th">{h}</th>)}</tr>
              </thead>
              <tbody>
                {payments.map(p => (
                  <tr key={p.id} className="table-row">
                    <td className="td font-mono text-xs text-gray-500 dark:text-gray-400">{p.serial_no || '—'}</td>
                    <td className="td font-bold text-gray-900 dark:text-gray-100">{p.flat_number}</td>
                    <td className="td text-gray-600 dark:text-gray-400">{p.resident_name || '—'}</td>
                    <td className="td text-gray-500 dark:text-gray-400 text-xs">{new Date(p.paid_at).toLocaleDateString('en-IN')}</td>
                    <td className="td font-semibold text-green-700 dark:text-green-400">₹{parseFloat(p.amount).toLocaleString('en-IN')}</td>
                    <td className="td">
                      <div className="flex flex-col">
                        <span className={`badge ${modeColors[p.mode]||'badge-gray'}`}>{p.mode?.toUpperCase()}</span>
                        {p.reference_no && <span className="text-[10px] text-gray-400 mt-0.5 truncate max-w-[100px]">{p.reference_no}</span>}
                      </div>
                    </td>
                    <td className="td">
                      {p.status === 'verified' && <span className="text-xs font-medium text-green-600 bg-green-50 dark:bg-green-900/30 dark:text-green-400 px-2 py-0.5 rounded-full">Verified</span>}
                      {p.status === 'pending'  && <span className="text-xs font-medium text-blue-600 bg-blue-50 dark:bg-blue-900/30 dark:text-blue-400 px-2 py-0.5 rounded-full animate-pulse">Pending</span>}
                      {p.status === 'rejected' && <span className="text-xs font-medium text-red-600 bg-red-50 dark:bg-red-900/30 dark:text-red-400 px-2 py-0.5 rounded-full">Rejected</span>}
                    </td>
                    <td className="td">
                      {p.status === 'pending' ? (
                        <div className="flex items-center gap-1">
                          <button 
                            className="p-1 rounded-md text-green-600 hover:bg-green-50 dark:hover:bg-green-900/30 tooltip-wrap" 
                            title="Verify & Generate Receipt"
                            onClick={() => verifyMutation.mutate(p.id)}
                            disabled={verifyMutation.isLoading}
                          >
                            <Check size={16} />
                          </button>
                          <button 
                            className="p-1 rounded-md text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 tooltip-wrap" 
                            title="Reject"
                            onClick={() => rejectMutation.mutate(p.id)}
                            disabled={rejectMutation.isLoading}
                          >
                            <X size={16} />
                          </button>
                        </div>
                      ) : p.serial_no ? (
                        <button className="btn btn-ghost text-xs py-1 px-2" onClick={() => downloadReceipt(p.receipt_id, p.serial_no)}>
                          <Download size={12} /> PDF
                        </button>
                      ) : <span className="text-xs text-gray-400">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Cash modal */}
      {showCash && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-sm p-6 border border-gray-100 dark:border-gray-800">
            <h2 className="font-bold text-gray-900 dark:text-gray-100 text-lg mb-4">Record Offline Payment</h2>
            <form onSubmit={e => { e.preventDefault(); cashMutation.mutate(cashForm); }} className="space-y-4">
              <div>
                <label className="label">Flat Number</label>
                <select className="input" required value={cashForm.bill_flat} onChange={e => setCashForm(p=>({...p,bill_flat:e.target.value}))}>
                  <option value="">Select flat…</option>
                  {flatOptions.map(n => <option key={n} value={n}>Flat {n}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Month</label>
                  <select className="input" value={cashForm.month_sel} onChange={e => setCashForm(p=>({...p,month_sel:e.target.value}))}>
                    {MONTHS.map((m,i) => <option key={i} value={i+1}>{m}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Year</label>
                  <select className="input" value={cashForm.year_sel} onChange={e => setCashForm(p=>({...p,year_sel:e.target.value}))}>
                    {[2024,2025,2026].map(y => <option key={y} value={y}>{y}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label">Amount (₹)</label><input className="input" type="number" min="1" required value={cashForm.amount} onChange={e => setCashForm(p=>({...p,amount:e.target.value}))} /></div>
                <div>
                  <label className="label">Mode</label>
                  <select className="input" value={cashForm.mode} onChange={e => setCashForm(p=>({...p,mode:e.target.value}))}>
                    {['cash','cheque','neft','rtgs','upi'].map(m => <option key={m} value={m}>{m.toUpperCase()}</option>)}
                  </select>
                </div>
              </div>
              <div><label className="label">Reference No. (optional)</label><input className="input" placeholder="Cheque no / UTR" value={cashForm.reference_no} onChange={e => setCashForm(p=>({...p,reference_no:e.target.value}))} /></div>
              <div className="flex gap-3 pt-2">
                <button type="button" className="btn btn-secondary flex-1 justify-center" onClick={() => setShowCash(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary flex-1 justify-center" disabled={cashMutation.isLoading}>
                  {cashMutation.isLoading ? 'Recording…' : 'Mark Paid + Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
