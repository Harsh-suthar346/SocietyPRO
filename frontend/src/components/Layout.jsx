import React, { useState } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import {
  LayoutDashboard, Receipt, CreditCard, FolderOpen,
  Bell, User, FileText, LogOut, Building2, Menu, X,
  Sun, Moon, Users, Settings, Calendar, TrendingDown
} from 'lucide-react';

const adminNav = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/billing',   icon: Receipt,         label: 'Billing Engine' },
  { to: '/payments',  icon: CreditCard,      label: 'Payments' },
  { to: '/expenses',  icon: TrendingDown,    label: 'Expenses' },
  { to: '/residents', icon: Users,           label: 'Residents' },
  { to: '/amenities', icon: Calendar,        label: 'Amenities' },
  { to: '/documents', icon: FolderOpen,      label: 'Document Vault' },
  { to: '/notify',    icon: Bell,            label: 'Reminders' },
];
const residentNav = [
  { to: '/portal',    icon: User,     label: 'My Flat' },
  { to: '/receipts',  icon: FileText, label: 'My Receipts' },
  { to: '/amenities', icon: Calendar, label: 'Amenities' },
  { to: '/expenses',  icon: TrendingDown, label: 'Expenses' },
  { to: '/documents', icon: FolderOpen, label: 'Documents' },
  { to: '/profile',   icon: Settings, label: 'My Profile' },
];
const guardNav = [
  { to: '/guard-portal', icon: Users, label: 'Visitor Log' },
];

export default function Layout() {
  const { user, logout, isAdmin } = useAuth();
  const { dark, toggle } = useTheme();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  
  const isGuard = user?.role === 'guard';
  const nav = isAdmin ? adminNav : isGuard ? guardNav : residentNav;

  const handleLogout = () => { logout(); navigate('/login'); };

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-white dark:bg-gray-900 transition-colors">
      {/* Logo */}
      <div className="px-5 py-5 border-b border-gray-100 dark:border-gray-800">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-brand-700 flex items-center justify-center">
            <Building2 size={18} className="text-white" />
          </div>
          <div>
            <div className="font-semibold text-gray-900 dark:text-gray-100 text-sm leading-tight">SocietyPro</div>
            <div className="text-xs text-gray-400 dark:text-gray-500">Sunrise Heights CHS</div>
          </div>
          {/* Theme toggle */}
          <button
            onClick={toggle}
            className="ml-auto p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors"
            title={dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {dark ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        <div className="text-[10px] font-semibold text-gray-400 dark:text-gray-600 uppercase tracking-wider px-3 mb-2">
          {isAdmin ? 'Admin Panel' : 'Resident'}
        </div>
        {nav.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to} to={to}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                isActive
                  ? 'bg-brand-700 text-white shadow-sm'
                  : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-gray-100'
              }`
            }
          >
            <Icon size={16} />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* User card */}
      <div className="p-3 border-t border-gray-100 dark:border-gray-800">
        <div className="flex items-center gap-3 px-2 py-2 rounded-xl bg-gray-50 dark:bg-gray-800">
          <div className="w-8 h-8 rounded-lg bg-brand-100 dark:bg-brand-900 flex items-center justify-center text-brand-700 dark:text-brand-400 font-semibold text-sm">
            {user?.name?.[0]?.toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-gray-800 dark:text-gray-200 truncate">{user?.name}</div>
            <div className="text-[10px] text-gray-400 dark:text-gray-500 capitalize">
              {user?.role} {user?.flat_number ? `· Flat ${user.flat_number}` : ''}
            </div>
          </div>
          <button onClick={handleLogout} className="p-1.5 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-400 dark:text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 transition-colors">
            <LogOut size={14} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-gray-50 dark:bg-gray-950 overflow-hidden transition-colors">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-56 flex-col bg-white dark:bg-gray-900 border-r border-gray-100 dark:border-gray-800 shrink-0">
        <SidebarContent />
      </aside>

      {/* Mobile sidebar overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-56 h-full shadow-xl">
            <button className="absolute top-4 right-4 p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 z-10 text-gray-600 dark:text-gray-400" onClick={() => setMobileOpen(false)}>
              <X size={16} />
            </button>
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main content */}
      <main className="flex-1 overflow-y-auto">
        {/* Mobile header */}
        <div className="lg:hidden flex items-center gap-3 px-4 py-3 bg-white dark:bg-gray-900 border-b border-gray-100 dark:border-gray-800">
          <button onClick={() => setMobileOpen(true)} className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-600 dark:text-gray-400">
            <Menu size={18} />
          </button>
          <span className="font-semibold text-sm text-gray-800 dark:text-gray-200">SocietyPro</span>
          <button
            onClick={toggle}
            className="ml-auto p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400 dark:text-gray-500 transition-colors"
          >
            {dark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
        <div className="p-4 lg:p-6 max-w-7xl mx-auto">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
