import React, { useState } from 'react';
import { X, MessageSquare, Mail, CheckCircle, Download } from 'lucide-react';
import api from '../utils/api';
import toast from 'react-hot-toast';

export default function FlatModal({ flat, onClose, onUpdate }) {
  const [loading, setLoading] = useState('');

  const markPaid = async () => {
    if (!flat.bill_id) return toast.error('No bill generated for this flat yet');
    setLoading('pay');
    try {
      await api.post('/payments/cash', {
        bill_id: flat.bill_id,
        amount: parseFloat(flat.total_amount) - parseFloat(flat.paid_amount || 0),
        mode: 'cash',
      });
      toast.success(`Flat ${flat.flat_number} marked as paid!`);
      onUpdate();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed');
    } finally { setLoading(''); }
  };

  const sendEmail = async () => {
    if (!flat.bill_id) return toast.error('No bill for this flat');
    setLoading('email');
    try {
      await api.post('/notify/email', { bill_id: flat.bill_id });
      toast.success('Email reminder sent!');
    } catch { toast.error('Failed to send email'); }
    finally { setLoading(''); }
  };

  const sendWhatsApp = async () => {
    if (!flat.bill_id) return toast.error('No bill for this flat');
    setLoading('wa');
    try {
      const r = await api.post('/notify/whatsapp', { bill_id: flat.bill_id });
      if (r.data.success) toast.success('WhatsApp sent!');
      else toast.success('WhatsApp message prepared (Twilio not configured)');
    } catch { toast.error('Failed'); }
    finally { setLoading(''); }
  };

  const isPaid = flat.status === 'paid';
  const remaining = flat.total_amount ? parseFloat(flat.total_amount) - parseFloat(flat.paid_amount || 0) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
        {/* Header */}
        <div className={`px-5 py-4 ${isPaid ? 'bg-green-50 border-b border-green-100' : 'bg-red-50 border-b border-red-100'}`}>
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-gray-900">Flat {flat.flat_number}</h2>
              <p className="text-sm text-gray-500">{flat.resident_name || 'No resident registered'}</p>
            </div>
            <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-white/60 text-gray-400">
              <X size={16} />
            </button>
          </div>
          <div className="mt-2">
            <span className={`badge ${isPaid ? 'badge-green' : flat.status === 'partial' ? 'badge-amber' : 'badge-red'}`}>
              {flat.status || 'No bill'}
            </span>
          </div>
        </div>

        {/* Details */}
        <div className="p-5 space-y-3">
          {[
            ['Floor', flat.floor],
            ['Unit', flat.unit],
            ['Email', flat.email || '—'],
            ['Phone', flat.phone || '—'],
            ...(flat.total_amount ? [
              ['Total Bill', `₹${parseFloat(flat.total_amount).toLocaleString('en-IN')}`],
              ['Paid', `₹${parseFloat(flat.paid_amount||0).toLocaleString('en-IN')}`],
              ['Balance', `₹${remaining?.toLocaleString('en-IN') || '0'}`],
              ['Due Date', flat.due_date ? new Date(flat.due_date).toLocaleDateString('en-IN') : '—'],
            ] : [['Bill', 'Not generated yet']]),
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between text-sm">
              <span className="text-gray-400">{k}</span>
              <span className="font-medium text-gray-800">{v}</span>
            </div>
          ))}
        </div>

        {/* Actions */}
        <div className="px-5 pb-5 space-y-2">
          {!isPaid && flat.bill_id && (
            <button className="btn btn-primary w-full justify-center" onClick={markPaid} disabled={!!loading}>
              <CheckCircle size={15} />
              {loading === 'pay' ? 'Processing…' : 'Mark as Paid (Cash)'}
            </button>
          )}
          {isPaid && flat.bill_id && (
            <button className="btn btn-secondary w-full justify-center">
              <Download size={15} /> Download Receipt
            </button>
          )}
          {!isPaid && (
            <div className="grid grid-cols-2 gap-2">
              <button className="btn justify-center py-2 text-xs bg-[#25D366] text-white border-[#25D366] hover:bg-[#128C7E]"
                onClick={sendWhatsApp} disabled={!!loading}>
                <MessageSquare size={13} />
                {loading === 'wa' ? '…' : 'WhatsApp'}
              </button>
              <button className="btn btn-secondary justify-center py-2 text-xs"
                onClick={sendEmail} disabled={!!loading}>
                <Mail size={13} />
                {loading === 'email' ? '…' : 'Email'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
