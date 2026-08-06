// ── NotifyPage.jsx ──────────────────────────────────────────────────────────
import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { MessageSquare, Mail, Send } from 'lucide-react';
import api from '../utils/api';
import toast from 'react-hot-toast';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const now = new Date();

export function NotifyPage() {
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year,  setYear]  = useState(now.getFullYear());

  const { data: dash } = useQuery(
    ['dashboard', month, year],
    () => api.get(`/dashboard?month=${month}&year=${year}`).then(r => r.data)
  );

  const pending = (dash?.flats || []).filter(f => f.status === 'pending' || f.status === 'partial');

  const notify = async (bill_id, channel) => {
    try {
      if (channel === 'email') await api.post('/notify/email', { bill_id });
      else await api.post('/notify/whatsapp', { bill_id });
      toast.success(`${channel === 'email' ? 'Email' : 'WhatsApp'} reminder sent!`);
    } catch { toast.error('Failed to send reminder'); }
  };

  const notifyAll = async (channel) => {
    const billIds = pending.filter(f => f.bill_id).map(f => f.bill_id);
    for (const bid of billIds) await notify(bid, channel);
    toast.success(`Sent to all ${billIds.length} pending flats`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Send Reminders</h1>
          <p className="text-sm text-gray-400 mt-0.5">Notify pending residents via WhatsApp or Email</p>
        </div>
        <div className="flex items-center gap-2">
          <select className="input !w-auto text-sm py-2" value={month} onChange={e => setMonth(+e.target.value)}>
            {MONTHS.map((m,i) => <option key={i} value={i+1}>{m}</option>)}
          </select>
          <select className="input !w-auto text-sm py-2" value={year} onChange={e => setYear(+e.target.value)}>
            {[2024,2025,2026].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <button className="btn py-2 text-sm bg-[#25D366] text-white border-[#25D366] hover:bg-[#128C7E]" onClick={() => notifyAll('whatsapp')}>
            <MessageSquare size={13} /> All WhatsApp
          </button>
          <button className="btn btn-secondary text-sm" onClick={() => notifyAll('email')}>
            <Mail size={13} /> All Email
          </button>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-50 flex items-center justify-between">
          <h2 className="font-semibold text-gray-800">Pending Flats — {MONTHS[month-1]} {year}</h2>
          <span className="badge badge-red">{pending.length} pending</span>
        </div>
        {!pending.length ? (
          <div className="p-10 text-center text-gray-400 text-sm">All flats have paid for this month!</div>
        ) : (
          <div className="divide-y divide-gray-50">
            {pending.map(flat => (
              <div key={flat.flat_number} className="flex items-center gap-4 px-5 py-3.5 hover:bg-gray-50/60 transition-colors">
                <div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center">
                  <span className="text-sm font-bold text-red-600">{flat.flat_number}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-gray-800">{flat.resident_name || 'No resident'}</div>
                  <div className="text-xs text-gray-400">
                    {flat.email || 'No email'} {flat.phone ? `· ${flat.phone}` : ''}
                  </div>
                </div>
                <div className="text-sm font-bold text-red-600">
                  ₹{(parseFloat(flat.total_amount||0) - parseFloat(flat.paid_amount||0)).toLocaleString('en-IN')}
                </div>
                <span className={`badge ${flat.status === 'partial' ? 'badge-amber' : 'badge-red'}`}>{flat.status}</span>
                <div className="flex gap-2 shrink-0">
                  <button className="btn py-1.5 px-3 text-xs bg-[#25D366] text-white border-[#25D366] hover:bg-[#128C7E]"
                    onClick={() => notify(flat.bill_id, 'whatsapp')}>
                    <MessageSquare size={12} /> WA
                  </button>
                  <button className="btn btn-secondary py-1.5 px-3 text-xs" onClick={() => notify(flat.bill_id, 'email')}>
                    <Mail size={12} /> Email
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default NotifyPage;
