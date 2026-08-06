import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import BillingPage from './pages/BillingPage';
import PaymentsPage from './pages/PaymentsPage';
import DocumentsPage from './pages/DocumentsPage';
import NotifyPage from './pages/NotifyPage';
import ResidentPortalPage from './pages/ResidentPortalPage';
import ReceiptsPage from './pages/ReceiptsPage';
import ResidentsPage from './pages/ResidentsPage';
import ProfilePage from './pages/ProfilePage';
import GuardPortalPage from './pages/GuardPortalPage';
import AmenitiesPage from './pages/AmenitiesPage';
import ExpensesPage from './pages/ExpensesPage';

function ProtectedRoute({ children, adminOnly, guardOnly }) {
  const { user, loading } = useAuth();
  if (loading) return (
    <div className="flex items-center justify-center h-screen bg-gray-50 dark:bg-gray-950">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-brand-700 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-gray-400 dark:text-gray-500">Loading…</p>
      </div>
    </div>
  );
  if (!user) return <Navigate to="/login" replace />;
  if (adminOnly && user.role !== 'admin') return <Navigate to="/portal" replace />;
  if (guardOnly && user.role !== 'admin' && user.role !== 'guard') return <Navigate to="/portal" replace />;
  return children;
}

function AppRoutes() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/login"    element={!user ? <LoginPage /> : <Navigate to="/" />} />
      <Route path="/register" element={!user ? <RegisterPage /> : <Navigate to="/" />} />
      <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
        <Route index element={<Navigate to={user?.role === 'admin' ? '/dashboard' : user?.role === 'guard' ? '/guard-portal' : '/portal'} replace />} />
        <Route path="dashboard" element={<ProtectedRoute adminOnly><DashboardPage /></ProtectedRoute>} />
        <Route path="billing"   element={<ProtectedRoute adminOnly><BillingPage /></ProtectedRoute>} />
        <Route path="payments"  element={<ProtectedRoute adminOnly><PaymentsPage /></ProtectedRoute>} />
        <Route path="residents" element={<ProtectedRoute adminOnly><ResidentsPage /></ProtectedRoute>} />
        <Route path="documents" element={<ProtectedRoute><DocumentsPage /></ProtectedRoute>} />
        <Route path="notify"    element={<ProtectedRoute adminOnly><NotifyPage /></ProtectedRoute>} />
        <Route path="portal"    element={<ProtectedRoute><ResidentPortalPage /></ProtectedRoute>} />
        <Route path="receipts"  element={<ProtectedRoute><ReceiptsPage /></ProtectedRoute>} />
        <Route path="amenities" element={<ProtectedRoute><AmenitiesPage /></ProtectedRoute>} />
        <Route path="expenses"  element={<ProtectedRoute><ExpensesPage /></ProtectedRoute>} />
        <Route path="profile"   element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
        <Route path="guard-portal" element={<ProtectedRoute guardOnly><GuardPortalPage /></ProtectedRoute>} />
      </Route>
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}
