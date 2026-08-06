import React, { useState } from 'react';
import { useMutation } from 'react-query';
import { User, Phone, Mail, Lock, Save, Eye, EyeOff, Building2 } from 'lucide-react';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const [profileForm, setProfileForm] = useState({ name: user?.name || '', phone: user?.phone || '' });
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  const profileMutation = useMutation(
    data => api.patch('/residents/me/profile', data),
    {
      onSuccess: (res, data) => {
        updateUser(data);
        toast.success('Profile updated successfully!');
      },
      onError: err => toast.error(err.response?.data?.error || 'Failed to update profile'),
    }
  );

  const passwordMutation = useMutation(
    data => api.patch('/residents/me/password', data),
    {
      onSuccess: () => {
        toast.success('Password changed successfully!');
        setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      },
      onError: err => toast.error(err.response?.data?.error || 'Failed to change password'),
    }
  );

  const handleProfile = e => {
    e.preventDefault();
    profileMutation.mutate(profileForm);
  };

  const handlePassword = e => {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      toast.error('New passwords do not match');
      return;
    }
    passwordMutation.mutate({
      currentPassword: pwForm.currentPassword,
      newPassword: pwForm.newPassword,
    });
  };

  return (
    <div className="space-y-6 max-w-xl">
      <div>
        <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">My Profile</h1>
        <p className="text-sm text-gray-400 dark:text-gray-500 mt-0.5">Update your contact details and change your password</p>
      </div>

      {/* Identity card */}
      <div className="card p-5 flex items-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-brand-700 flex items-center justify-center text-white text-xl font-bold shrink-0">
          {user?.name?.[0]?.toUpperCase()}
        </div>
        <div>
          <div className="text-lg font-bold text-gray-900 dark:text-gray-100">{user?.name}</div>
          <div className="flex items-center gap-3 mt-1 text-sm text-gray-400 dark:text-gray-500">
            <span className="flex items-center gap-1"><Mail size={12} /> {user?.email}</span>
            {user?.flat_number && (
              <span className="flex items-center gap-1"><Building2 size={12} /> Flat {user?.flat_number}</span>
            )}
          </div>
          <span className="badge badge-blue mt-2">{user?.role}</span>
        </div>
      </div>

      {/* Update profile */}
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-5">
          <div className="w-8 h-8 rounded-xl bg-brand-50 dark:bg-brand-950 flex items-center justify-center">
            <User size={15} className="text-brand-700 dark:text-brand-400" />
          </div>
          <h2 className="font-semibold text-gray-900 dark:text-gray-100">Personal Information</h2>
        </div>
        <form onSubmit={handleProfile} className="space-y-4">
          <div>
            <label className="label">Full Name</label>
            <input
              className="input"
              value={profileForm.name}
              onChange={e => setProfileForm(p => ({ ...p, name: e.target.value }))}
              required
            />
          </div>
          <div>
            <label className="label">Phone Number</label>
            <div className="relative">
              <Phone size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                className="input pl-9"
                placeholder="9876543210"
                value={profileForm.phone}
                onChange={e => setProfileForm(p => ({ ...p, phone: e.target.value }))}
              />
            </div>
          </div>
          <div>
            <label className="label">Email Address</label>
            <div className="relative">
              <Mail size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
              <input className="input pl-9" value={user?.email} disabled readOnly />
            </div>
            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">Email cannot be changed. Contact admin if needed.</p>
          </div>
          <button type="submit" className="btn btn-primary" disabled={profileMutation.isLoading}>
            <Save size={14} />
            {profileMutation.isLoading ? 'Saving…' : 'Save Changes'}
          </button>
        </form>
      </div>

      {/* Change password */}
      <div className="card p-5">
        <div className="flex items-center gap-2 mb-5">
          <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950 flex items-center justify-center">
            <Lock size={15} className="text-amber-700 dark:text-amber-400" />
          </div>
          <h2 className="font-semibold text-gray-900 dark:text-gray-100">Change Password</h2>
        </div>
        <form onSubmit={handlePassword} className="space-y-4">
          <div>
            <label className="label">Current Password</label>
            <div className="relative">
              <input
                className="input pr-10"
                type={showCurrent ? 'text' : 'password'}
                placeholder="Your current password"
                required
                value={pwForm.currentPassword}
                onChange={e => setPwForm(p => ({ ...p, currentPassword: e.target.value }))}
              />
              <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300" onClick={() => setShowCurrent(v => !v)}>
                {showCurrent ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>
          <div>
            <label className="label">New Password</label>
            <div className="relative">
              <input
                className="input pr-10"
                type={showNew ? 'text' : 'password'}
                placeholder="Min 6 characters"
                required minLength={6}
                value={pwForm.newPassword}
                onChange={e => setPwForm(p => ({ ...p, newPassword: e.target.value }))}
              />
              <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300" onClick={() => setShowNew(v => !v)}>
                {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>
          <div>
            <label className="label">Confirm New Password</label>
            <input
              className="input"
              type="password"
              placeholder="Re-enter new password"
              required minLength={6}
              value={pwForm.confirmPassword}
              onChange={e => setPwForm(p => ({ ...p, confirmPassword: e.target.value }))}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={passwordMutation.isLoading}>
            <Lock size={14} />
            {passwordMutation.isLoading ? 'Changing…' : 'Change Password'}
          </button>
        </form>
      </div>
    </div>
  );
}
