/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useCallback, useEffect, useState } from 'react';
import { AuthScreen } from './components/auth/AuthScreen';
import { WorkspaceShell } from './components/layout/WorkspaceShell';
import { ToastProvider } from './components/ui/Primitives';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CirclesPage } from './pages/yuscoop/CirclesPage';
import { ContributionsPage } from './pages/yuscoop/ContributionsPage';
import { LoansPage } from './pages/yuscoop/LoansPage';
import { MemberDetailsPage } from './pages/yuscoop/MemberDetailsPage';
import { MembersPage } from './pages/yuscoop/MembersPage';
import { PayoutsPage } from './pages/yuscoop/PayoutsPage';
import { RepaymentsPage } from './pages/yuscoop/RepaymentsPage';
import { ReportsPage } from './pages/yuscoop/ReportsPage';
import { SavingsPage } from './pages/yuscoop/SavingsPage';
import { TransactionsPage } from './pages/yuscoop/TransactionsPage';
import { YuscoopDashboard } from './pages/yuscoop/YuscoopDashboard';

const AUTH_ROUTES = new Set([
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/password-updated',
]);

function normalizeRoute(pathname: string): string {
  if (!pathname || pathname === '/') return '/yuscoop';
  return pathname.endsWith('/') && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
}

function AppRouter() {
  const { session, loading, passwordRecoveryMode } = useAuth();
  const [route, setRoute] = useState<string>(() =>
    normalizeRoute(typeof window !== 'undefined' ? window.location.pathname : '/yuscoop')
  );

  const navigate = useCallback((nextRoute: string) => {
    const normalized = normalizeRoute(nextRoute);
    setRoute(normalized);
    if (typeof window !== 'undefined' && window.location.pathname !== normalized) {
      window.history.pushState({}, '', normalized);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(normalizeRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (session && !passwordRecoveryMode && AUTH_ROUTES.has(route) && route !== '/reset-password') {
      navigate('/yuscoop');
    }
  }, [session, passwordRecoveryMode, route, navigate]);

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#0E1242] text-white">
        <div className="h-[70px] w-[216px] overflow-hidden rounded-sm bg-white p-1.5 shadow-sm">
          <img
            src="/assets/aistudio/WhatsApp_Image_2026-12-03_at_3.53.58_PM_95b4c28f.jpeg"
            alt="YUSFOOK Consulting and Associates LTD"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center"
          />
        </div>
        <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#F59E0B] border-t-transparent" />
        <p className="text-xs text-[#CBD5E1]">Loading workspace...</p>
      </div>
    );
  }

  if (passwordRecoveryMode) {
    return <AuthScreen initialView="reset-password" />;
  }

  if (!session) {
    return <AuthScreen />;
  }

  if (route === '/reset-password') {
    return <AuthScreen initialView="reset-password" />;
  }

  const renderPage = () => {
    switch (route) {
      case '/yuscoop':
        return <YuscoopDashboard onNavigate={navigate} />;
      case '/yuscoop/circles':
        return <CirclesPage />;
      case '/yuscoop/members':
        return <MembersPage />;
      case '/yuscoop/contributions':
        return <ContributionsPage />;
      case '/yuscoop/payouts':
        return <PayoutsPage />;
      case '/yuscoop/reports':
        return <ReportsPage />;
      case '/yuscoop/savings':
        return <SavingsPage />;
      case '/yuscoop/member-details':
        return <MemberDetailsPage />;
      case '/yuscoop/loans':
        return <LoansPage onNavigate={navigate} />;
      case '/yuscoop/repayments':
        return <RepaymentsPage />;
      case '/yuscoop/transactions':
        return <TransactionsPage />;
      default:
        return <YuscoopDashboard onNavigate={navigate} />;
    }
  };

  return (
    <WorkspaceShell currentRoute={route} onNavigate={navigate}>
      {renderPage()}
    </WorkspaceShell>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppRouter />
      </AuthProvider>
    </ToastProvider>
  );
}
