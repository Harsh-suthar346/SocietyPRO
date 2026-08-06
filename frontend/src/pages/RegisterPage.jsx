import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

export default function RegisterPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', flat_number: '' });
  const [loading, setLoading] = useState(false);
  const set = k => e => setForm(p => ({ ...p, [k]: e.target.value }));

  const handle = async e => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post('/auth/register', { ...form, flat_number: parseInt(form.flat_number) });
      await login(form.email, form.password);
      navigate('/portal');
      toast.success('Account created! Welcome.');
    } catch (err) {
      toast.error(err.response?.data?.error || err.response?.data?.errors?.[0]?.msg || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  // Generate flat options
  const flatOptions = [];
  for (let f = 1; f <= 5; f++) for (let u = 1; u <= 4; u++) flatOptions.push(f * 100 + u);

  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-50 to-white flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-brand-700 mb-4 shadow-lg shadow-brand-200">
            <Building2 size={28} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Create Account</h1>
          <p className="text-gray-500 text-sm mt-1">Resident Registration</p>
        </div>

        <div className="card p-6 shadow-md shadow-gray-100">
          <form onSubmit={handle} className="space-y-4">
            <div>
              <label className="label">Full Name</label>
              <input className="input" type="text" placeholder="Ramesh Sharma" required value={form.name} onChange={set('name')} />
            </div>
            <div>
              <label className="label">Email</label>
              <input className="input" type="email" placeholder="you@example.com" required value={form.email} onChange={set('email')} />
            </div>
            <div>
              <label className="label">Phone (for WhatsApp reminders)</label>
              <input className="input" type="tel" placeholder="9876543210" value={form.phone} onChange={set('phone')} />
            </div>
            <div>
              <label className="label">Your Flat Number</label>
              <select className="input" required value={form.flat_number} onChange={set('flat_number')}>
                <option value="">Select flat…</option>
                {flatOptions.map(n => (
                  <option key={n} value={n}>Flat {n} (Floor {Math.floor(n/100)})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Password (min 8 chars)</label>
              <input className="input" type="password" placeholder="••••••••" required minLength={8} value={form.password} onChange={set('password')} />
            </div>
            <button className="btn btn-primary w-full justify-center py-2.5" type="submit" disabled={loading}>
              {loading ? 'Creating account…' : 'Create account'}
            </button>
          </form>
          <p className="text-center text-sm text-gray-500 mt-4">
            Already registered? <Link to="/login" className="text-brand-700 font-medium hover:underline">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
