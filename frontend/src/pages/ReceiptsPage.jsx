import React from 'react';
import { useQuery } from 'react-query';
import { Download, FileText } from 'lucide-react';
import api from '../utils/api';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

export default function ReceiptsPage() {
  const { data: receipts, isLoading } = useQuery(
    'my-receipts',
    () => api.get('/receipts').then(r => r.data)
  );

  const downloadReceipt = async (id, serial) => {
    try {
      const res = await api.get(`/receipts/${id}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a'); a.href = url; a.download = `${serial}.pdf`; a.click();
      URL.revokeObjectURL(url);
    } catch { alert('Receipt file not available'); }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-xl font-bold text-gray-900">My Receipts</h1>
        <p className="text-sm text-gray-400 mt-0.5">Download PDF receipts for all payments</p>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[...Array(4)].map((_,i) => <div key={i} className="h-16 bg-gray-100 rounded-2xl animate-pulse" />)}
        </div>
      ) : !receipts?.length ? (
        <div className="card p-12 text-center">
          <FileText size={40} className="mx-auto text-gray-200 mb-3" />
          <p className="text-gray-400 text-sm">No receipts yet. Receipts appear after payment confirmation.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {receipts.map(r => (
            <div key={r.id} className="card p-4 flex items-center gap-4 hover:shadow-md transition-shadow group">
              <div className="w-10 h-10 rounded-xl bg-green-50 flex items-center justify-center shrink-0">
                <FileText size={18} className="text-green-600" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-gray-900 font-mono">{r.serial_no}</div>
                <div className="text-xs text-gray-400 mt-0.5">
                  {r.month_label} · ₹{parseFloat(r.amount).toLocaleString('en-IN')} · {new Date(r.generated_at).toLocaleDateString('en-IN')}
                </div>
              </div>
              <button
                className="btn btn-primary text-xs py-2 px-3 opacity-80 group-hover:opacity-100"
                onClick={() => downloadReceipt(r.id, r.serial_no)}
              >
                <Download size={13} /> PDF
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
