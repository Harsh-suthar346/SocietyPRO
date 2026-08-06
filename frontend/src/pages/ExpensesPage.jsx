import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { Plus, Trash2, TrendingDown, IndianRupee } from 'lucide-react';
import api from '../utils/api';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts';

const CATEGORIES = ['Electricity', 'Security', 'Maintenance', 'Water', 'Cleaning', 'Repairs', 'Miscellaneous'];
const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#06b6d4', '#8b5cf6', '#ef4444', '#6b7280'];

export default function ExpensesPage() {
  const qc = useQueryClient();
  const { isAdmin } = useAuth();
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ title: '', amount: '', category: 'Maintenance', date_incurred: new Date().toISOString().split('T')[0] });

  const { data: expenses, isLoading: loadingExp } = useQuery('expenses', () => api.get('/expenses').then(r => r.data));
  const { data: summary, isLoading: loadingSum } = useQuery('expenses-summary', () => api.get('/expenses/summary').then(r => r.data));

  const addMutation = useMutation(
    newExp => api.post('/expenses', newExp),
    {
      onSuccess: () => {
        toast.success('Expense recorded successfully');
        qc.invalidateQueries('expenses');
        qc.invalidateQueries('expenses-summary');
        setShowAdd(false);
        setForm({ title: '', amount: '', category: 'Maintenance', date_incurred: new Date().toISOString().split('T')[0] });
      },
      onError: err => toast.error(err.response?.data?.error || 'Failed to record expense')
    }
  );

  const deleteMutation = useMutation(
    id => api.delete(`/expenses/${id}`),
    {
      onSuccess: () => {
        toast.success('Expense deleted');
        qc.invalidateQueries('expenses');
        qc.invalidateQueries('expenses-summary');
      },
      onError: err => toast.error('Failed to delete expense')
    }
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    addMutation.mutate({ ...form, amount: parseFloat(form.amount) });
  };

  const chartData = summary?.map(s => ({
    name: s.category,
    value: parseFloat(s.total)
  })) || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Society Expenses</h1>
          <p className="text-sm text-gray-400 dark:text-gray-500 mt-0.5">Transparency in maintenance spending</p>
        </div>
        {isAdmin && (
          <button className="btn btn-primary text-sm" onClick={() => setShowAdd(true)}>
            <Plus size={16} /> Record Expense
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Side: Summary Chart */}
        <div className="card p-6 lg:col-span-1 h-[400px] flex flex-col">
          <h2 className="font-semibold text-gray-800 dark:text-gray-200 flex items-center gap-2 mb-4">
            <TrendingDown size={18} className="text-brand-600" /> Spending Breakdown
          </h2>
          {loadingSum ? (
            <div className="flex-1 flex items-center justify-center text-gray-400">Loading chart...</div>
          ) : chartData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-gray-400">No data available</div>
          ) : (
            <div className="flex-1 w-full min-h-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartData}
                    cx="50%"
                    cy="45%"
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={5}
                    dataKey="value"
                  >
                    {chartData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    formatter={(value) => `₹${value.toLocaleString('en-IN')}`}
                    contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                  />
                  <Legend verticalAlign="bottom" height={36} wrapperStyle={{ fontSize: '12px' }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Right Side: Expense List */}
        <div className="card lg:col-span-2 overflow-hidden flex flex-col h-[400px]">
          <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/20">
            <h2 className="font-semibold text-gray-800 dark:text-gray-200">Recent Transactions</h2>
          </div>
          <div className="flex-1 overflow-y-auto p-0">
            {loadingExp ? (
              <div className="p-8 text-center text-gray-400">Loading expenses...</div>
            ) : !expenses?.length ? (
              <div className="p-8 text-center text-gray-400">No expenses recorded yet.</div>
            ) : (
              <table className="w-full">
                <thead className="bg-white dark:bg-gray-900 sticky top-0 border-b border-gray-100 dark:border-gray-800 shadow-sm z-10">
                  <tr>
                    <th className="th text-left py-3 px-5 text-xs font-semibold text-gray-500 uppercase">Date</th>
                    <th className="th text-left py-3 px-5 text-xs font-semibold text-gray-500 uppercase">Details</th>
                    <th className="th text-left py-3 px-5 text-xs font-semibold text-gray-500 uppercase">Category</th>
                    <th className="th text-right py-3 px-5 text-xs font-semibold text-gray-500 uppercase">Amount</th>
                    {isAdmin && <th className="th py-3 px-5"></th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-800/50">
                  {expenses.map(e => (
                    <tr key={e.id} className="hover:bg-gray-50/50 dark:hover:bg-gray-800/50 transition-colors">
                      <td className="py-3 px-5 text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap">
                        {new Date(e.date_incurred).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                      </td>
                      <td className="py-3 px-5">
                        <div className="font-medium text-gray-900 dark:text-gray-100">{e.title}</div>
                        {isAdmin && <div className="text-[10px] text-gray-400 mt-0.5">By: {e.recorded_by_name}</div>}
                      </td>
                      <td className="py-3 px-5">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-300">
                          {e.category}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right font-semibold text-gray-900 dark:text-gray-100 whitespace-nowrap">
                        ₹{parseFloat(e.amount).toLocaleString('en-IN')}
                      </td>
                      {isAdmin && (
                        <td className="py-3 px-5 text-right w-10">
                          <button onClick={() => { if(window.confirm('Delete this expense?')) deleteMutation.mutate(e.id); }} className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                            <Trash2 size={14} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Add Expense Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl p-6 w-full max-w-md border border-gray-100 dark:border-gray-800">
            <h2 className="font-bold text-gray-900 dark:text-gray-100 text-lg mb-4 flex items-center gap-2">
              <IndianRupee size={18} className="text-brand-600" /> Record Expense
            </h2>
            
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="label">Title / Description</label>
                <input type="text" className="input" required placeholder="e.g. Lift repair" value={form.title} onChange={e => setForm({...form, title: e.target.value})} />
              </div>
              
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Amount (₹)</label>
                  <input type="number" min="1" step="0.01" className="input" required value={form.amount} onChange={e => setForm({...form, amount: e.target.value})} />
                </div>
                <div>
                  <label className="label">Category</label>
                  <select className="input" value={form.category} onChange={e => setForm({...form, category: e.target.value})}>
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="label">Date Incurred</label>
                <input type="date" className="input" required max={new Date().toISOString().split('T')[0]} value={form.date_incurred} onChange={e => setForm({...form, date_incurred: e.target.value})} />
              </div>

              <div className="flex gap-3 justify-end mt-6 pt-2 border-t border-gray-100 dark:border-gray-800">
                <button type="button" className="btn btn-ghost" onClick={() => setShowAdd(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary" disabled={addMutation.isLoading}>
                  {addMutation.isLoading ? 'Recording...' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
