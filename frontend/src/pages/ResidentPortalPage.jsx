import React, { useState } from 'react';
import { useQuery, useQueryClient } from 'react-query';
import { Link } from 'react-router-dom';
import { CheckCircle, AlertCircle, AlertTriangle, Download, CreditCard, Building, X, Clock } from 'lucide-react';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];

const SOCIETY_NAME   = 'Sunrise Heights CHS';

export default function ResidentPortalPage() {
  const qc = useQueryClient();
  const { user } = useAuth();
  
  // State for Bank Transfer modal
  const [showBankTransfer, setShowBankTransfer] = useState(false);
  const [referenceNo, setReferenceNo] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const { data: payments, isLoading } = useQuery(
    'my-payments',
    () => api.get('/payments').then(r => r.data)
  );

  const { data: me } = useQuery('me', () => api.get('/auth/me').then(r => r.data));
  const { data: activeBill } = useQuery('my-bill', () => api.get('/billing/my-bill').then(r => r.data));

  const flat_number = me?.flat_number;
  
  // Check if there's a pending offline payment
  const hasPendingOfflinePayment = payments?.some(p => p.bill_id === activeBill?.id && p.status === 'pending');

  const isPaid = activeBill === null;
  const isOverdue = activeBill?.is_overdue;
  const daysOverdue = activeBill?.days_overdue || 0;
  const amountDue = activeBill ? parseFloat(activeBill.total_amount) - parseFloat(activeBill.paid_amount) : 0;

  const currentYear = new Date().getFullYear();
  const totalPaidThisYear = (payments || [])
    .filter(p => new Date(p.paid_at).getFullYear() === currentYear && p.status === 'verified')
    .reduce((s, p) => s + parseFloat(p.amount), 0);

  const downloadReceipt = async (p) => {
    try {
      const res = await api.get(`/receipts/${p.receipt_id}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a'); a.href = url; a.download = `${p.serial_no}.pdf`; a.click();
      URL.revokeObjectURL(url);
    } catch { toast.error('Receipt not available'); }
  };

  const handlePayment = async () => {
    if (!window.Razorpay) { toast.error('Razorpay SDK failed to load'); return; }
    try {
      toast.loading('Initializing payment...', { id: 'rzp' });
      const { data: { order, key } } = await api.post('/payments/razorpay/order', { bill_id: activeBill.id });
      toast.dismiss('rzp');

      const options = {
        key,
        amount: order.amount,
        currency: 'INR',
        name: SOCIETY_NAME,
        description: `Maintenance — ${MONTH_NAMES[(activeBill.month-1)]} ${activeBill.year}`,
        order_id: order.id,
        handler: async (response) => {
          toast.loading('Verifying payment...', { id: 'verify' });
          try {
            await api.post('/payments/razorpay/verify', {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              bill_id: activeBill.id
            });
            toast.success('Payment successful! 🎉', { id: 'verify' });
            qc.invalidateQueries('my-bill');
            qc.invalidateQueries('my-payments');
          } catch (err) {
            toast.error(err.response?.data?.error || 'Verification failed', { id: 'verify' });
          }
        },
        prefill: { name: user?.name, email: user?.email, contact: user?.phone || '' },
        theme: { color: '#15803d' },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', r => toast.error('Payment failed: ' + r.error.description));
      rzp.open();
    } catch (err) {
      toast.error(err.response?.data?.error || err.message, { id: 'rzp' });
    }
  };

  const handleReportOffline = async (e) => {
    e.preventDefault();
    if (!referenceNo.trim()) return toast.error('Please enter the reference number');
    
    setSubmitting(true);
    try {
      await api.post('/payments/report_offline', { 
        bill_id: activeBill.id, 
        reference_no: referenceNo,
        amount: amountDue
      });
      toast.success('Payment reported! Admin will verify soon.');
      setShowBankTransfer(false);
      setReferenceNo('');
      qc.invalidateQueries('my-payments');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to report payment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">My Flat Portal</h1>
        <p className="text-sm text-gray-400 dark:text-gray-500 mt-0.5">Flat {flat_number} — {user?.name}</p>
      </div>

      {/* ── Overdue Banner ── */}
      {isOverdue && !isPaid && !hasPendingOfflinePayment && (
        <div className="rounded-2xl bg-orange-50 dark:bg-orange-950 border border-orange-200 dark:border-orange-800 p-4 flex items-start gap-3">
          <AlertTriangle size={18} className="text-orange-600 dark:text-orange-400 shrink-0 mt-0.5" />
          <div className="flex-1">
            <div className="font-semibold text-orange-800 dark:text-orange-300">
              Bill Overdue — {daysOverdue} day{daysOverdue !== 1 ? 's' : ''} past due
            </div>
            <div className="text-xs text-orange-600 dark:text-orange-400 mt-0.5">
              Your maintenance bill for {MONTH_NAMES[(activeBill.month||1)-1]} {activeBill.year} was due on{' '}
              {new Date(activeBill.due_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}.
              Please pay as soon as possible to avoid late fees.
            </div>
          </div>
        </div>
      )}

      {/* ── Verification Pending Banner ── */}
      {hasPendingOfflinePayment && (
        <div className="rounded-2xl bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 p-4 flex items-start gap-3">
          <Clock size={18} className="text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
          <div className="flex-1">
            <div className="font-semibold text-blue-800 dark:text-blue-300">
              Payment Pending Verification
            </div>
            <div className="text-xs text-blue-600 dark:text-blue-400 mt-0.5">
              You have reported a bank transfer for this bill. The admin will verify it shortly. Your receipt will be generated once verified.
            </div>
          </div>
        </div>
      )}

      {/* ── Flat Hero Card ── */}
      <div className="rounded-2xl overflow-hidden shadow-sm">
        <div className="bg-gradient-to-br from-brand-700 to-brand-900 p-6 text-white">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-5xl font-bold">{flat_number}</div>
              <div className="text-brand-200 text-sm mt-1">Floor {me?.floor} · {user?.name}</div>
              <div className="flex gap-2 mt-3">
                {isPaid
                  ? <span className="inline-flex items-center gap-1.5 bg-white/20 text-white text-xs px-3 py-1 rounded-full"><CheckCircle size={11} />Current Month: Paid</span>
                  : hasPendingOfflinePayment
                    ? <span className="inline-flex items-center gap-1.5 bg-blue-400/40 text-white text-xs px-3 py-1 rounded-full"><Clock size={11} />Verification Pending</span>
                    : isOverdue
                      ? <span className="inline-flex items-center gap-1.5 bg-orange-400/40 text-white text-xs px-3 py-1 rounded-full"><AlertTriangle size={11} />OVERDUE — {daysOverdue} days</span>
                      : <span className="inline-flex items-center gap-1.5 bg-red-400/30 text-white text-xs px-3 py-1 rounded-full"><AlertCircle size={11} />Current Month: Pending</span>
                }
              </div>
            </div>
            <div className="text-right">
              <div className="text-brand-200 text-xs mb-1">Verified Paid in {currentYear}</div>
              <div className="text-3xl font-bold">₹{totalPaidThisYear.toLocaleString('en-IN')}</div>
            </div>
          </div>
        </div>

        {/* Payment action bar */}
        {!isPaid && activeBill && !hasPendingOfflinePayment && (
          <div className={`border-t px-6 py-4 flex items-center justify-between gap-3 flex-wrap ${
            isOverdue
              ? 'bg-orange-50 dark:bg-orange-950 border-orange-100 dark:border-orange-900'
              : 'bg-red-50 dark:bg-red-950 border-red-100 dark:border-red-900'
          }`}>
            <div>
              <div className={`text-sm font-semibold ${isOverdue ? 'text-orange-700 dark:text-orange-300' : 'text-red-700 dark:text-red-400'}`}>
                {isOverdue ? `⚠️  Overdue — ₹${amountDue.toLocaleString('en-IN')} due` : `Payment Due — ₹${amountDue.toLocaleString('en-IN')}`}
              </div>
              <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Due date: {new Date(activeBill.due_date).toLocaleDateString('en-IN')}
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                className="btn btn-secondary text-sm"
                onClick={() => setShowBankTransfer(true)}
                title="Pay via Bank Transfer"
              >
                <Building size={14} /> Bank Transfer
              </button>
              <button className="btn btn-primary text-sm" onClick={handlePayment}>
                <CreditCard size={14} /> Pay Online
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Offline Bank Transfer Modal ── */}
      {showBankTransfer && activeBill && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl p-6 w-full max-w-md border border-gray-100 dark:border-gray-800">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-gray-900 dark:text-gray-100 text-lg flex items-center gap-2">
                <Building size={18} className="text-brand-600" /> Offline Bank Transfer
              </h2>
              <button onClick={() => setShowBankTransfer(false)} className="btn-ghost p-1.5 rounded-lg">
                <X size={16} />
              </button>
            </div>
            
            <div className="bg-gray-50 dark:bg-gray-800/50 p-4 rounded-xl border border-gray-100 dark:border-gray-700 mb-6">
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-3 uppercase font-semibold tracking-wider">Society Bank Details</p>
              <div className="space-y-2 text-sm text-gray-800 dark:text-gray-200">
                <div className="flex justify-between">
                  <span className="text-gray-500 dark:text-gray-400">Account Name:</span>
                  <span className="font-medium">{SOCIETY_NAME}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500 dark:text-gray-400">Account Number:</span>
                  <span className="font-medium tracking-wide">30901234567890</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500 dark:text-gray-400">IFSC Code:</span>
                  <span className="font-medium">SBIN0001234</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500 dark:text-gray-400">Bank Name:</span>
                  <span className="font-medium">State Bank of India</span>
                </div>
              </div>
            </div>
            
            <form onSubmit={handleReportOffline}>
              <div className="mb-4">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-sm font-semibold text-gray-800 dark:text-gray-200">Amount to transfer</label>
                  <span className="font-bold text-brand-600 dark:text-brand-400">₹{amountDue.toLocaleString('en-IN')}</span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">Please transfer the exact amount and enter the reference number below.</p>
                
                <label className="label">UTR / Reference Number</label>
                <input 
                  type="text" 
                  required
                  placeholder="e.g. UTR NO: 123456789012"
                  className="input"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                />
              </div>
              <div className="flex gap-3 justify-end mt-6">
                <button type="button" className="btn btn-ghost" onClick={() => setShowBankTransfer(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Reporting...' : 'Report Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Payment History ── */}
      <div className="card overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
          <h2 className="font-semibold text-gray-800 dark:text-gray-200">Payment History</h2>
          <Link to="/receipts" className="text-xs text-brand-700 dark:text-brand-400 hover:underline">All receipts →</Link>
        </div>
        {isLoading ? (
          <div className="p-8 text-center text-gray-400 dark:text-gray-500 text-sm">Loading…</div>
        ) : !payments?.length ? (
          <div className="p-8 text-center text-gray-400 dark:text-gray-500 text-sm">No payments recorded yet</div>
        ) : (
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-gray-800/60 border-b border-gray-100 dark:border-gray-800">
              <tr>
                {['Period','Amount','Mode', 'Status', 'Date','Receipt'].map(h => <th key={h} className="th">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {payments.map(p => (
                <tr key={p.id} className="table-row">
                  <td className="td font-medium">{MONTHS[(p.month||1)-1]} {p.year}</td>
                  <td className="td font-semibold text-green-700 dark:text-green-400">₹{parseFloat(p.amount).toLocaleString('en-IN')}</td>
                  <td className="td"><span className="badge badge-blue">{p.mode?.toUpperCase()}</span></td>
                  <td className="td">
                    {p.status === 'verified' ? (
                      <span className="text-xs font-medium text-green-600 bg-green-50 dark:bg-green-900/30 dark:text-green-400 px-2 py-0.5 rounded-full flex items-center w-fit gap-1"><CheckCircle size={10} /> Verified</span>
                    ) : p.status === 'pending' ? (
                      <span className="text-xs font-medium text-blue-600 bg-blue-50 dark:bg-blue-900/30 dark:text-blue-400 px-2 py-0.5 rounded-full flex items-center w-fit gap-1"><Clock size={10} /> Pending</span>
                    ) : (
                      <span className="text-xs font-medium text-red-600 bg-red-50 dark:bg-red-900/30 dark:text-red-400 px-2 py-0.5 rounded-full flex items-center w-fit gap-1"><X size={10} /> Rejected</span>
                    )}
                  </td>
                  <td className="td text-xs text-gray-400 dark:text-gray-500">{new Date(p.paid_at).toLocaleDateString('en-IN')}</td>
                  <td className="td">
                    {p.serial_no ? (
                      <button className="btn btn-ghost text-xs py-1 px-2" onClick={() => downloadReceipt(p)}>
                        <Download size={12} /> PDF
                      </button>
                    ) : p.status === 'pending' ? (
                      <span className="text-xs text-gray-400">Awaiting config</span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
