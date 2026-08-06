import React, { useState } from 'react';
import { useQuery } from 'react-query';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { TrendingUp, Users, CheckCircle, Clock, IndianRupee } from 'lucide-react';
import api from '../utils/api';
import FlatModal from '../components/FlatModal';
import toast from 'react-hot-toast';

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const now = new Date();

function statusColor(status) {
  if (status === 'paid')    return 'bg-green-50 border-green-200 hover:border-green-400';
  if (status === 'partial') return 'bg-amber-50 border-amber-200 hover:border-amber-400';
  return 'bg-red-50 border-red-200 hover:border-red-400';
}
function statusDot(status) {
  if (status === 'paid')    return 'bg-green-500';
  if (status === 'partial') return 'bg-amber-500';
  return 'bg-red-400';
}

export default function DashboardPage() {
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year,  setYear]  = useState(now.getFullYear());
  const [selectedFlat, setSelectedFlat] = useState(null);

  const { data, isLoading, refetch } = useQuery(
    ['dashboard', month, year],
    () => api.get(`/dashboard?month=${month}&year=${year}`).then(r => r.data),
    { keepPreviousData: true }
  );

  if (isLoading) return (
    <div className="animate-pulse space-y-4">
      <div className="h-8 bg-gray-100 rounded-xl w-48" />
      <div className="grid grid-cols-4 gap-4">{[...Array(4)].map((_,i) => <div key={i} className="h-24 bg-gray-100 rounded-2xl" />)}</div>
      <div className="h-64 bg-gray-100 rounded-2xl" />
    </div>
  );

  const s = data?.summary || {};
  const flats = data?.flats || [];
  const floors = [5,4,3,2,1];
  const paid    = parseInt(s.paid_count    || 0);
  const pending = parseInt(s.pending_count || 0);
  const partial = parseInt(s.partial_count || 0);
  const total   = parseInt(s.total_bills   || 20);
  const rate    = total ? Math.round(paid / total * 100) : 0;

  const chartData = MONTHS.map((m, i) => ({
    name: m,
    collected: i < (month - 1) ? Math.round(Math.random() * 80000 + 40000) : 0,
  }));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Building Overview</h1>
          <p className="text-sm text-gray-400 mt-0.5">Sunrise Heights CHS — {MONTHS[month-1]} {year}</p>
        </div>
        <div className="flex items-center gap-2">
          <select className="input !w-auto text-sm py-2" value={month} onChange={e => setMonth(+e.target.value)}>
            {MONTHS.map((m,i) => <option key={i} value={i+1}>{m}</option>)}
          </select>
          <select className="input !w-auto text-sm py-2" value={year} onChange={e => setYear(+e.target.value)}>
            {[2024,2025,2026].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </div>

      {/* Metric cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label:'Total Units', value:20, sub:'5 floors × 4 flats', icon:Users, color:'text-blue-600 bg-blue-50' },
          { label:'Paid',    value:paid,    sub:`₹${(paid*4500).toLocaleString('en-IN')}`, icon:CheckCircle, color:'text-green-600 bg-green-50' },
          { label:'Pending', value:pending, sub:`₹${(pending*4500).toLocaleString('en-IN')}`, icon:Clock, color:'text-red-600 bg-red-50' },
          { label:'Collected', value:`${rate}%`, sub:`₹${parseInt(s.total_collected||0).toLocaleString('en-IN')}`, icon:TrendingUp, color:'text-brand-700 bg-brand-50' },
        ].map(({ label, value, sub, icon: Icon, color }) => (
          <div key={label} className="card p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-medium text-gray-400">{label}</span>
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${color}`}>
                <Icon size={15} />
              </div>
            </div>
            <div className="text-2xl font-bold text-gray-900">{value}</div>
            <div className="text-xs text-gray-400 mt-0.5">{sub}</div>
            {label === 'Collected' && (
              <div className="mt-3 h-1.5 rounded-full bg-gray-100 overflow-hidden">
                <div className="h-full bg-brand-600 rounded-full transition-all" style={{ width: `${rate}%` }} />
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Floor Grid */}
        <div className="lg:col-span-2 card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-800">Floor-wise Status Map</h2>
            <div className="flex items-center gap-3 text-xs text-gray-500">
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-green-500 inline-block" />Paid</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-red-400 inline-block" />Pending</span>
              <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-500 inline-block" />Partial</span>
            </div>
          </div>
          <div className="space-y-2.5">
            {floors.map(floor => {
              const rowFlats = flats.filter(f => f.floor === floor);
              // Fallback if no billing generated yet
              const display = rowFlats.length ? rowFlats : [1,2,3,4].map(u => ({
                floor, unit: u, flat_number: floor*100+u, status: null,
                resident_name: null, total_amount: null
              }));
              return (
                <div key={floor} className="flex items-center gap-3">
                  <span className="text-xs text-gray-400 w-14 text-right shrink-0">Floor {floor}</span>
                  <div className="grid grid-cols-4 gap-2 flex-1">
                    {display.map(flat => (
                      <button
                        key={flat.flat_number}
                        onClick={() => setSelectedFlat(flat)}
                        className={`relative rounded-xl border p-3 text-left transition-all hover:shadow-sm active:scale-95 ${
                          flat.status ? statusColor(flat.status) : 'bg-gray-50 border-gray-200'
                        }`}
                      >
                        <div className={`absolute top-2 right-2 w-2 h-2 rounded-full ${flat.status ? statusDot(flat.status) : 'bg-gray-300'}`} />
                        <div className="text-sm font-bold text-gray-800">{flat.flat_number}</div>
                        <div className="text-[10px] text-gray-500 mt-0.5 truncate">{flat.resident_name || '—'}</div>
                        {flat.total_amount && (
                          <div className="text-[10px] mt-1 font-medium text-gray-600">
                            ₹{parseInt(flat.total_amount).toLocaleString('en-IN')}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Chart + recent */}
        <div className="space-y-5">
          <div className="card p-5">
            <h2 className="font-semibold text-gray-800 mb-4 text-sm">Collection — {year}</h2>
            <ResponsiveContainer width="100%" height={140}>
              <BarChart data={chartData} barSize={12}>
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
                <YAxis hide />
                <Tooltip
                  formatter={v => [`₹${v.toLocaleString('en-IN')}`, 'Collected']}
                  contentStyle={{ borderRadius: 10, border: 'none', boxShadow: '0 4px 20px rgba(0,0,0,0.08)', fontSize: 12 }}
                />
                <Bar dataKey="collected" fill="#15803d" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="card p-4">
            <h2 className="font-semibold text-gray-800 text-sm mb-3">Recent Payments</h2>
            <div className="space-y-2">
              {(data?.recentPayments || []).slice(0, 5).map(p => (
                <div key={p.id} className="flex items-center justify-between text-sm">
                  <div>
                    <span className="font-medium text-gray-700">Flat {p.flat_number}</span>
                    <span className="text-gray-400 text-xs ml-2">{p.resident_name}</span>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold text-green-700">₹{parseInt(p.amount).toLocaleString('en-IN')}</div>
                    <div className="text-[10px] text-gray-400">{p.mode?.toUpperCase()}</div>
                  </div>
                </div>
              ))}
              {!data?.recentPayments?.length && (
                <p className="text-xs text-gray-400 text-center py-4">No payments recorded yet</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {selectedFlat && (
        <FlatModal flat={selectedFlat} onClose={() => setSelectedFlat(null)} onUpdate={() => { refetch(); setSelectedFlat(null); }} />
      )}
    </div>
  );
}
